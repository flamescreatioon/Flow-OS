"""FusionBridge - local control bridge for Autodesk Fusion 360.

Runs inside Fusion 360 as an add-in. It listens on 127.0.0.1 and exposes a
token-guarded JSON-RPC endpoint so an external MCP server (the ZCode
`fusion-360` plugin) can inspect and drive the active design.

Design notes:
  * The Fusion API is not thread-safe, so HTTP worker threads never touch it.
    Requests are handed to the main thread with `fireCustomEvent`, executed
    there, and their results are handed back through a per-request event.
  * Only loopback traffic is accepted, an Origin header is rejected (so a web
    page cannot drive CAD through the browser), and every request must carry
    the token stored beside this file.
"""

import hmac
import json
import math
import os
import secrets
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import adsk.core
import adsk.fusion

VERSION = "0.1.0"
ADDIN_DIR = os.path.dirname(os.path.abspath(__file__))
TOKEN_FILE = os.path.join(ADDIN_DIR, ".bridge-token")
HOST = "127.0.0.1"
PORT = int(os.environ.get("FUSION_BRIDGE_PORT", "8765"))
EVENT_ID = "FusionBridge.dispatch"
ALLOW_EVAL = os.environ.get("FUSION_BRIDGE_ALLOW_EVAL", "0").strip() == "1"
MAX_BODY_BYTES = 4 * 1024 * 1024


class BridgeError(Exception):
    """A request that failed for a reason the caller can act on."""


# --------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------

def _attr(obj, name, default=None):
    """Read an attribute that may be missing on older Fusion builds."""
    if obj is None:
        return default
    try:
        return getattr(obj, name)
    except Exception:
        return default


def _fusion_version(app):
    """Best-effort Fusion build string; VersionInfo attributes vary by release."""
    info = _attr(app, "versionInfo")
    if info is None:
        return None
    for name in ("version", "productVersion", "buildId", "serviceVersion"):
        value = _attr(info, name)
        if value:
            return value
    return str(info) or None


def _require_str(params, key):
    value = params.get(key)
    if not isinstance(value, str) or not value.strip():
        raise BridgeError("'%s' must be a non-empty string" % key)
    return value.strip()


def _require_number(params, key, default=None):
    value = params.get(key, default)
    if value is None:
        raise BridgeError("'%s' is required" % key)
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise BridgeError("'%s' must be a number" % key)
    if math.isnan(number) or math.isinf(number):
        raise BridgeError("'%s' must be a finite number" % key)
    return number


def _optional_int(params, key, default):
    value = params.get(key, default)
    try:
        return int(value)
    except (TypeError, ValueError):
        raise BridgeError("'%s' must be an integer" % key)


def _display_units(design):
    units = _attr(_attr(design, "unitsManager"), "distanceDisplayUnits")
    return units or "cm"


def _to_cm(design, value):
    """Convert a number expressed in document display units into Fusion's cm."""
    units = _display_units(design)
    try:
        return float(design.unitsManager.convert(float(value), units, "cm"))
    except Exception:
        # Fusion documents default to cm-based internal units; if conversion is
        # unavailable, treat the value as already being in internal units.
        return float(value)


def _from_cm(design, value):
    if value is None:
        return None
    try:
        return round(float(design.unitsManager.convert(float(value), "cm", _display_units(design))), 6)
    except Exception:
        return round(float(value), 6)


def _require_design(app):
    document = app.activeDocument
    if document is None:
        raise BridgeError("No active document. Create or open a Fusion design first.")
    design = adsk.fusion.Design.cast(app.activeProduct)
    if design is None:
        raise BridgeError(
            "The active document is not a Fusion design (active type: %s)."
            % (_attr(app, "activeDocumentType") or "unknown")
        )
    return document, design


def _component_by_name(design, name):
    components = design.allComponents
    if not name:
        return design.rootComponent
    wanted = str(name).strip().lower()
    for index in range(components.count):
        component = components.item(index)
        if str(_attr(component, "name", "")).strip().lower() == wanted:
            return component
    raise BridgeError("Component not found: %s" % name)


def _body_by_name(design, name):
    components = design.allComponents
    wanted = str(name).strip().lower()
    for ci in range(components.count):
        component = components.item(ci)
        bodies = component.bRepBodies
        for bi in range(bodies.count):
            body = bodies.item(bi)
            if str(_attr(body, "name", "")).strip().lower() == wanted:
                return body
    raise BridgeError("Body not found: %s" % name)


def _body_points(components):
    points = []
    for ci in range(components.count):
        component = components.item(ci)
        bodies = component.bRepBodies
        for bi in range(bodies.count):
            box = _attr(bodies.item(bi), "boundingBox")
            low = _attr(box, "minPoint")
            high = _attr(box, "maxPoint")
            if low is None or high is None:
                continue
            points.append((low.x, low.y, low.z))
            points.append((high.x, high.y, high.z))
    return points


def _bbox_summary(design, components):
    points = _body_points(components)
    if not points:
        return None
    xs = [point[0] for point in points]
    ys = [point[1] for point in points]
    zs = [point[2] for point in points]
    return {
        "min": [_from_cm(design, min(xs)), _from_cm(design, min(ys)), _from_cm(design, min(zs))],
        "max": [_from_cm(design, max(xs)), _from_cm(design, max(ys)), _from_cm(design, max(zs))],
        "size": [
            _from_cm(design, max(xs) - min(xs)),
            _from_cm(design, max(ys) - min(ys)),
            _from_cm(design, max(zs) - min(zs)),
        ],
    }


def _sketch_index(component, sketch):
    sketches = component.sketches
    name = _attr(sketch, "name")
    for index in range(sketches.count):
        candidate = sketches.item(index)
        if candidate is sketch or _attr(candidate, "name") == name:
            return index
    return sketches.count - 1


def _viewport(app):
    viewport = _attr(app, "activeViewport")
    if viewport is None:
        raise BridgeError(
            "No active viewport. Fusion may be minimised or no document is open."
        )
    return viewport


def _fit_view(app):
    """Frame the model. Uses Viewport.fit when available, otherwise the camera."""
    viewport = _viewport(app)
    fit = _attr(viewport, "fit")
    if callable(fit):
        try:
            fit()
            return True
        except Exception:
            pass

    design = adsk.fusion.Design.cast(app.activeProduct)
    camera = _attr(viewport, "camera")
    if design is None or camera is None:
        return False
    points = _body_points(design.allComponents)
    if not points:
        return False
    xs = [point[0] for point in points]
    ys = [point[1] for point in points]
    zs = [point[2] for point in points]
    center = adsk.core.Point3D.create(
        (min(xs) + max(xs)) / 2.0,
        (min(ys) + max(ys)) / 2.0,
        (min(zs) + max(zs)) / 2.0,
    )
    diagonal = math.sqrt(
        (max(xs) - min(xs)) ** 2 + (max(ys) - min(ys)) ** 2 + (max(zs) - min(zs)) ** 2
    )
    try:
        camera.target = center
        camera.isPerspective = False
        camera.viewExtents = max(diagonal * 1.25, 1.0)
        viewport.camera = camera
        return True
    except Exception:
        return False


# --------------------------------------------------------------------------
# Operations. Each takes (app, params) and returns JSON-serialisable data.
# --------------------------------------------------------------------------

def _op_status(app, params):
    document = app.activeDocument
    design = adsk.fusion.Design.cast(app.activeProduct)
    payload = {
        "bridge": "ok",
        "addinVersion": VERSION,
        "port": PORT,
        "fusionVersion": _fusion_version(app),
        "evalEnabled": ALLOW_EVAL,
        "canExecutePython": ALLOW_EVAL,
        "document": _attr(document, "name"),
        "documentOpen": document is not None,
        "design": design is not None,
        "modified": bool(_attr(document, "isModified", False)),
    }
    if design is not None:
        payload["units"] = _display_units(design)
    return payload


def _op_documents(app, params):
    documents = app.documents
    active = app.activeDocument
    items = []
    for index in range(documents.count):
        document = documents.item(index)
        data_file = _attr(document, "dataFile")
        items.append(
            {
                "index": index,
                "name": _attr(document, "name"),
                "filePath": _attr(data_file, "filePath"),
                "modified": bool(_attr(document, "isModified", False)),
                "active": document is active,
            }
        )
    return {"count": len(items), "documents": items}


def _op_open_document(app, params):
    path = _require_str(params, "path")
    if not os.path.isfile(path):
        raise BridgeError("File not found: %s" % path)
    document = app.documents.open(path, True)
    return {"path": path, "document": _attr(document, "name")}


def _op_new_document(app, params):
    document = app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    return {"document": _attr(document, "name")}


def _op_design_info(app, params):
    document, design = _require_design(app)
    components = design.allComponents
    bodies = 0
    sketches = 0
    for index in range(components.count):
        component = components.item(index)
        bodies += component.bRepBodies.count
        sketches += component.sketches.count
    all_parameters = _attr(design, "allParameters")
    return {
        "document": _attr(document, "name"),
        "units": _display_units(design),
        "componentCount": components.count,
        "bodyCount": bodies,
        "sketchCount": sketches,
        "parameterCount": _attr(all_parameters, "count", 0),
        "timelineCount": _attr(_attr(design, "timeline"), "count", 0),
        "boundingBox": _bbox_summary(design, components),
        "components": [
            {
                "name": _attr(components.item(index), "name"),
                "bodies": components.item(index).bRepBodies.count,
                "sketches": components.item(index).sketches.count,
            }
            for index in range(components.count)
        ],
    }


def _op_parameters(app, params):
    document, design = _require_design(app)
    all_parameters = _attr(design, "allParameters")
    if all_parameters is None:
        raise BridgeError("This Fusion build does not expose design parameters.")
    items = []
    for index in range(all_parameters.count):
        parameter = all_parameters.item(index)
        items.append(
            {
                "name": _attr(parameter, "name"),
                "expression": _attr(parameter, "expression"),
                "value": _attr(parameter, "value"),
                "unit": _attr(parameter, "unit"),
                "comment": _attr(parameter, "comment"),
                "isUser": bool(_attr(parameter, "isUserParameter", False)),
            }
        )
    return {"units": _display_units(design), "count": len(items), "parameters": items}


def _op_set_parameter(app, params):
    document, design = _require_design(app)
    name = _require_str(params, "name")
    expression = _require_str(params, "expression")
    all_parameters = _attr(design, "allParameters")
    for index in range(all_parameters.count):
        parameter = all_parameters.item(index)
        if _attr(parameter, "name") == name:
            parameter.expression = expression
            return {
                "name": name,
                "expression": _attr(parameter, "expression"),
                "value": _attr(parameter, "value"),
            }
    raise BridgeError("Parameter not found: %s" % name)


def _op_bodies(app, params):
    document, design = _require_design(app)
    components = design.allComponents
    items = []
    for ci in range(components.count):
        component = components.item(ci)
        bodies = component.bRepBodies
        for bi in range(bodies.count):
            body = bodies.item(bi)
            properties = _attr(body, "physicalProperties")
            box = _attr(body, "boundingBox")
            low = _attr(box, "minPoint")
            high = _attr(box, "maxPoint")
            items.append(
                {
                    "name": _attr(body, "name"),
                    "component": _attr(component, "name"),
                    "visible": bool(_attr(body, "isVisible", False)),
                    "volume": _attr(properties, "volume"),
                    "area": _attr(properties, "area"),
                    "size": None
                    if low is None or high is None
                    else [
                        _from_cm(design, high.x - low.x),
                        _from_cm(design, high.y - low.y),
                        _from_cm(design, high.z - low.z),
                    ],
                }
            )
    return {"units": _display_units(design), "count": len(items), "bodies": items}


def _point(design, values):
    if not isinstance(values, (list, tuple)) or len(values) < 2:
        raise BridgeError("A point must be [x, y] in document units.")
    return adsk.core.Point3D.create(
        _to_cm(design, _require_number({"x": values[0]}, "x")),
        _to_cm(design, _require_number({"y": values[1]}, "y")),
        0.0,
    )


def _add_entity(design, sketch, entity):
    if not isinstance(entity, dict):
        raise BridgeError("Each sketch entity must be an object.")
    kind = str(entity.get("type", "")).strip().lower()
    curves = sketch.sketchCurves
    if kind == "line":
        curves.sketchLines.addByTwoPoints(_point(design, entity.get("start")), _point(design, entity.get("end")))
    elif kind in ("rect", "rectangle"):
        if entity.get("width") is not None and entity.get("height") is not None:
            origin = entity.get("origin", [0, 0])
            base = _point(design, origin)
            width = _to_cm(design, _require_number(entity, "width"))
            height = _to_cm(design, _require_number(entity, "height"))
            curves.sketchLines.addTwoPointRectangle(
                base, adsk.core.Point3D.create(base.x + width, base.y + height, 0.0)
            )
        else:
            curves.sketchLines.addTwoPointRectangle(
                _point(design, entity.get("min")), _point(design, entity.get("max"))
            )
    elif kind == "circle":
        curves.sketchCircles.addByCenterRadius(
            _point(design, entity.get("center")), _to_cm(design, _require_number(entity, "radius"))
        )
    else:
        raise BridgeError(
            "Unsupported sketch entity type '%s'. Use line, rectangle, or circle." % kind
        )
    return 1


def _op_sketch(app, params):
    document, design = _require_design(app)
    component = _component_by_name(design, params.get("component"))
    planes = {
        "XY": _attr(component, "xYConstructionPlane"),
        "XZ": _attr(component, "xZConstructionPlane"),
        "YZ": _attr(component, "yZConstructionPlane"),
    }
    plane_key = str(params.get("plane", "XY")).strip().upper()
    plane = planes.get(plane_key)
    if plane is None:
        raise BridgeError("'plane' must be one of XY, XZ, YZ (got '%s')." % params.get("plane"))
    sketch = component.sketches.add(plane)
    name = params.get("name")
    if isinstance(name, str) and name.strip():
        sketch.name = name.strip()

    entities = params.get("entities") or []
    if not isinstance(entities, list):
        raise BridgeError("'entities' must be an array.")
    created = sum(_add_entity(design, sketch, entity) for entity in entities)
    return {
        "sketch": _attr(sketch, "name"),
        "index": _sketch_index(component, sketch),
        "component": _attr(component, "name"),
        "entities": created,
        "profileCount": sketch.profiles.count,
    }


OPERATIONS = {
    "newbody": lambda: adsk.fusion.FeatureOperations.NewBodyFeatureOperation,
    "newcomponent": lambda: adsk.fusion.FeatureOperations.NewComponentFeatureOperation,
    "join": lambda: adsk.fusion.FeatureOperations.JoinFeatureOperation,
    "cut": lambda: adsk.fusion.FeatureOperations.CutFeatureOperation,
    "intersect": lambda: adsk.fusion.FeatureOperations.IntersectFeatureOperation,
}


def _op_extrude(app, params):
    document, design = _require_design(app)
    component = _component_by_name(design, params.get("component"))
    sketches = component.sketches
    if sketches.count == 0:
        raise BridgeError("Component '%s' has no sketches to extrude." % _attr(component, "name"))

    index = _optional_int(params, "sketchIndex", sketches.count - 1)
    if index < 0 or index >= sketches.count:
        raise BridgeError("sketchIndex %d is out of range (0..%d)." % (index, sketches.count - 1))
    sketch = sketches.item(index)
    profiles = sketch.profiles
    if profiles.count == 0:
        raise BridgeError("Sketch '%s' has no closed profiles." % _attr(sketch, "name"))

    collection = adsk.core.ObjectCollection.create()
    wanted = params.get("profileIndices")
    if wanted:
        if not isinstance(wanted, list):
            raise BridgeError("'profileIndices' must be an array.")
        for raw in wanted:
            profile_index = _optional_int({"i": raw}, "i", 0)
            if profile_index < 0 or profile_index >= profiles.count:
                raise BridgeError(
                    "profileIndex %d is out of range (0..%d)." % (profile_index, profiles.count - 1)
                )
            collection.add(profiles.item(profile_index))
    else:
        for profile_index in range(profiles.count):
            collection.add(profiles.item(profile_index))

    operation_name = str(params.get("operation", "newBody")).strip().lower()
    operation_factory = OPERATIONS.get(operation_name)
    if operation_factory is None:
        raise BridgeError("'operation' must be one of %s." % ", ".join(sorted(OPERATIONS)))

    distance = _to_cm(design, _require_number(params, "distance"))
    if distance == 0:
        raise BridgeError("'distance' must be non-zero.")

    direction = str(params.get("direction", "positive")).strip().lower()
    if direction not in ("positive", "negative", "symmetric"):
        raise BridgeError("'direction' must be positive, negative, or symmetric.")
    # A symmetric extent is measured on each side of the sketch plane, so halve
    # it to honour the caller's total distance.
    magnitude = abs(distance) / 2.0 if direction == "symmetric" else abs(distance)
    value_input = adsk.core.ValueInput.createByReal(magnitude)
    extrudes = component.features.extrudeFeatures
    extrude_input = extrudes.createInput(collection, operation_factory())
    extrude_input.isSolid = True
    if direction == "symmetric":
        extrude_input.setDistanceExtent(True, value_input)
    elif direction == "negative":
        try:
            extrude_input.setOneSideExtent(
                value_input, adsk.fusion.ExtentDirections.NegativeExtentDirection
            )
        except Exception:
            extrude_input.setDistanceExtent(False, value_input)
    else:
        extrude_input.setDistanceExtent(False, value_input)

    feature = extrudes.add(extrude_input)
    return {
        "feature": _attr(feature, "name"),
        "sketch": _attr(sketch, "name"),
        "profiles": collection.count,
        "distance": _from_cm(design, distance),
        "direction": direction,
        "operation": operation_name,
        "bodies": component.bRepBodies.count,
    }


def _op_box(app, params):
    document, design = _require_design(app)
    component = _component_by_name(design, params.get("component"))
    width = _require_number(params, "width")
    height = _require_number(params, "height")
    depth = _require_number(params, "depth")
    for label, value in (("width", width), ("height", height), ("depth", depth)):
        if value <= 0:
            raise BridgeError("'%s' must be greater than zero." % label)

    origin_values = params.get("origin")
    origin = origin_values if isinstance(origin_values, (list, tuple)) and len(origin_values) >= 2 else [0, 0]
    center = _point(design, origin)
    half_width = _to_cm(design, width) / 2.0
    half_height = _to_cm(design, height) / 2.0

    sketch = component.sketches.add(component.xYConstructionPlane)
    sketch.name = "Box %gx%gx%g" % (width, height, depth)
    sketch.sketchCurves.sketchLines.addTwoPointRectangle(
        adsk.core.Point3D.create(center.x - half_width, center.y - half_height, 0.0),
        adsk.core.Point3D.create(center.x + half_width, center.y + half_height, 0.0),
    )
    extrude_input = component.features.extrudeFeatures.createInput(
        sketch.profiles.item(0), adsk.fusion.FeatureOperations.NewBodyFeatureOperation
    )
    extrude_input.isSolid = True
    # Symmetric extents are per side, so half the requested thickness.
    extrude_input.setDistanceExtent(
        True, adsk.core.ValueInput.createByReal(_to_cm(design, depth) / 2.0)
    )
    feature = component.features.extrudeFeatures.add(extrude_input)
    return {
        "feature": _attr(feature, "name"),
        "sketchIndex": _sketch_index(component, sketch),
        "size": [width, height, depth],
        "units": _display_units(design),
        "bodies": component.bRepBodies.count,
    }


def _op_cylinder(app, params):
    document, design = _require_design(app)
    component = _component_by_name(design, params.get("component"))
    diameter = _require_number(params, "diameter")
    height = _require_number(params, "height")
    if diameter <= 0:
        raise BridgeError("'diameter' must be greater than zero.")
    if height <= 0:
        raise BridgeError("'height' must be greater than zero.")

    origin_values = params.get("origin")
    origin = origin_values if isinstance(origin_values, (list, tuple)) and len(origin_values) >= 2 else [0, 0]
    center = _point(design, origin)

    sketch = component.sketches.add(component.xYConstructionPlane)
    sketch.name = "Cylinder d%gh%g" % (diameter, height)
    sketch.sketchCurves.sketchCircles.addByCenterRadius(
        center, _to_cm(design, diameter) / 2.0
    )
    extrude_input = component.features.extrudeFeatures.createInput(
        sketch.profiles.item(0), adsk.fusion.FeatureOperations.NewBodyFeatureOperation
    )
    extrude_input.isSolid = True
    extrude_input.setDistanceExtent(False, adsk.core.ValueInput.createByReal(_to_cm(design, height)))
    feature = component.features.extrudeFeatures.add(extrude_input)
    return {
        "feature": _attr(feature, "name"),
        "sketchIndex": _sketch_index(component, sketch),
        "size": [diameter, height],
        "units": _display_units(design),
        "bodies": component.bRepBodies.count,
    }


def _op_screenshot(app, params):
    path = _require_str(params, "path")
    width = _optional_int(params, "width", 1400)
    height = _optional_int(params, "height", 900)
    if width < 64 or height < 64:
        raise BridgeError("'width' and 'height' must be at least 64 pixels.")
    directory = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)

    viewport = _viewport(app)
    fitted = False
    if params.get("fit", True):
        fitted = _fit_view(app)
        viewport = _viewport(app)
    if not viewport.saveAsImageFile(path, width, height):
        raise BridgeError("Fusion refused to save the viewport image to %s" % path)
    return {
        "path": path,
        "width": width,
        "height": height,
        "bytes": os.path.getsize(path) if os.path.exists(path) else None,
        "fitted": fitted,
    }


def _op_export(app, params):
    document, design = _require_design(app)
    path = _require_str(params, "path")
    fmt = str(params.get("format", "step")).strip().lower()
    body_name = params.get("body")
    directory = os.path.dirname(os.path.abspath(path))
    if directory:
        os.makedirs(directory, exist_ok=True)

    component = design.rootComponent
    body = _body_by_name(design, body_name) if body_name else None
    export_manager = design.exportManager

    if fmt == "step":
        options = export_manager.createSTEPExportOptions(path, body or component)
    elif fmt == "stl":
        options = export_manager.createSTLExportOptions(body or component, path)
    elif fmt == "obj":
        if body is None:
            raise BridgeError("OBJ export needs a single body; pass 'body' with its name.")
        options = export_manager.createOBJExportOptions(body, path)
    elif fmt in ("iges", "igs"):
        options = export_manager.createIGESExportOptions(path)
    elif fmt == "sat":
        options = export_manager.createSATExportOptions(path)
    elif fmt in ("f3d", "fusionarchive"):
        options = export_manager.createFusionArchiveExportOptions(path)
    else:
        raise BridgeError(
            "Unsupported format '%s'. Use step, stl, obj, iges, sat, or f3d." % fmt
        )

    succeeded = export_manager.execute(options)
    return {
        "path": path,
        "format": fmt,
        "body": body_name or None,
        "succeeded": bool(succeeded),
        "bytes": os.path.getsize(path) if os.path.exists(path) else None,
    }


def _op_save(app, params):
    document, design = _require_design(app)
    path = params.get("path")
    if isinstance(path, str) and path.strip():
        target = path.strip()
        directory = os.path.dirname(os.path.abspath(target))
        if directory:
            os.makedirs(directory, exist_ok=True)
        if not document.save(target):
            raise BridgeError("Fusion could not save the document to %s" % target)
        return {"document": _attr(document, "name"), "path": target, "bytes": os.path.getsize(target)}

    data_file = _attr(document, "dataFile")
    if data_file is None:
        raise BridgeError(
            "This document has never been saved. Pass an absolute .f3d path to save a copy."
        )
    data_file.save()
    return {"document": _attr(document, "name"), "path": _attr(data_file, "filePath")}


def _op_execute_python(app, params):
    if not ALLOW_EVAL:
        raise BridgeError(
            "Python execution is disabled. Set FUSION_BRIDGE_ALLOW_EVAL=1 in the environment "
            "that launches Fusion, restart Fusion, and run the add-in again."
        )
    code = _require_str(params, "code")
    scope = {
        "adsk": adsk,
        "app": app,
        "core": adsk.core,
        "fusion": adsk.fusion,
        "design": adsk.fusion.Design.cast(app.activeProduct),
        "result": None,
    }
    exec(compile(code, "<fusion_bridge>", "exec"), scope)  # noqa: S102 - explicitly opt-in
    result = scope.get("result")
    if result is None:
        return {"result": None}
    try:
        json.dumps(result)
        return {"result": result}
    except TypeError:
        return {"result": repr(result)}


OPERATIONS_BY_METHOD = {
    "status": _op_status,
    "documents": _op_documents,
    "open_document": _op_open_document,
    "new_document": _op_new_document,
    "design_info": _op_design_info,
    "parameters": _op_parameters,
    "set_parameter": _op_set_parameter,
    "bodies": _op_bodies,
    "sketch": _op_sketch,
    "extrude": _op_extrude,
    "box": _op_box,
    "cylinder": _op_cylinder,
    "screenshot": _op_screenshot,
    "export": _op_export,
    "save": _op_save,
    "execute_python": _op_execute_python,
}


def _execute(method, params):
    handler = OPERATIONS_BY_METHOD.get(method)
    if handler is None:
        raise BridgeError("Unknown bridge method: %s" % method)
    return handler(_state.get("app"), params or {})


# --------------------------------------------------------------------------
# Main-thread dispatch
# --------------------------------------------------------------------------

_state = {}
_pending = {}
_pending_lock = threading.Lock()


class _Dispatcher(adsk.core.CustomEventHandler):
    """Runs bridge requests on Fusion's main thread."""

    def notify(self, args):
        raw = _attr(args, "additionalInfo") or "{}"
        try:
            request = json.loads(raw)
        except ValueError:
            return
        _execute_and_store(request)


def _execute_and_store(request):
    request_id = request.get("id")
    with _pending_lock:
        slot = _pending.get(request_id)
    if slot is None:
        return
    try:
        response = {"id": request_id, "ok": True, "result": _execute(request.get("method"), request.get("params"))}
    except Exception as exc:  # surfaced to the caller, never swallowed
        response = {
            "id": request_id,
            "ok": False,
            "error": {
                "message": str(exc) or exc.__class__.__name__,
                "kind": exc.__class__.__name__,
                "traceback": traceback.format_exc(limit=6),
            },
        }
    slot["response"] = response
    slot["event"].set()


def _dispatch(request, timeout_seconds):
    """Send one request to the main thread and wait for its response."""
    if _state.get("use_direct"):
        # Fallback for builds without custom events: run inline under a lock.
        with _state["lock"]:
            try:
                return {"id": request["id"], "ok": True, "result": _execute(request.get("method"), request.get("params"))}
            except Exception as exc:
                return {
                    "id": request["id"],
                    "ok": False,
                    "error": {"message": str(exc) or exc.__class__.__name__, "kind": exc.__class__.__name__},
                }

    slot = {"event": threading.Event(), "response": None}
    with _pending_lock:
        _pending[request["id"]] = slot
    try:
        _state["app"].fireCustomEvent(
            EVENT_ID,
            json.dumps(
                {
                    "id": request["id"],
                    "method": request.get("method"),
                    "params": request.get("params") or {},
                }
            ),
        )
        if not slot["event"].wait(timeout_seconds):
            raise BridgeError(
                "Fusion did not answer within %ss. It may be busy with a command or a modal dialog."
                % timeout_seconds
            )
        return slot["response"] or {
            "id": request["id"],
            "ok": False,
            "error": {"message": "Fusion returned an empty response."},
        }
    finally:
        with _pending_lock:
            _pending.pop(request["id"], None)


# --------------------------------------------------------------------------
# HTTP transport
# --------------------------------------------------------------------------

class _Handler(BaseHTTPRequestHandler):
    server_version = "FusionBridge/" + VERSION

    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/health", "/"):
            self._send(404, {"ok": False, "error": {"message": "Not found"}})
            return
        if not self._authorized():
            return
        app = _state.get("app")
        self._send(
            200,
            {
                "ok": True,
                "result": {
                    "bridge": "ok",
                    "addinVersion": VERSION,
                    "port": PORT,
                    "fusionVersion": _fusion_version(app),
                },
            },
        )

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/rpc":
            self._send(404, {"ok": False, "error": {"message": "Not found"}})
            return
        if self.headers.get("Origin"):
            self._send(403, {"ok": False, "error": {"message": "Requests with an Origin header are rejected."}})
            return
        if not self._authorized():
            return
        content_type = (self.headers.get("Content-Type") or "").lower()
        if "application/json" not in content_type:
            self._send(415, {"ok": False, "error": {"message": "Content-Type must be application/json."}})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            self._send(400, {"ok": False, "error": {"message": "Empty request body."}})
            return
        if length > MAX_BODY_BYTES:
            self._send(413, {"ok": False, "error": {"message": "Request body too large."}})
            return
        try:
            request = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._send(400, {"ok": False, "error": {"message": "Body must be valid JSON."}})
            return
        if not isinstance(request, dict) or not request.get("method"):
            self._send(400, {"ok": False, "error": {"message": "'method' is required."}})
            return

        request_id = request.get("id") or secrets.token_hex(8)
        request["id"] = request_id
        try:
            timeout_seconds = float(request.get("timeout") or 120.0)
        except (TypeError, ValueError):
            timeout_seconds = 120.0
        timeout_seconds = max(5.0, min(timeout_seconds, 600.0))

        try:
            response = _dispatch(request, timeout_seconds)
        except BridgeError as exc:
            response = {"id": request_id, "ok": False, "error": {"message": str(exc)}}
        except Exception as exc:  # pragma: no cover - defensive transport guard
            response = {
                "id": request_id,
                "ok": False,
                "error": {
                    "message": "Bridge failure: %s" % (str(exc) or exc.__class__.__name__),
                    "traceback": traceback.format_exc(limit=6),
                },
            }
        self._send(200, response)

    def _authorized(self):
        presented = self.headers.get("X-Fusion-Token") or ""
        expected = _state.get("token") or ""
        if expected and hmac.compare_digest(presented, expected):
            return True
        self._send(
            401,
            {
                "ok": False,
                "error": {
                    "message": "Invalid bridge token.",
                    "hint": "Use the token in %s or unset FUSION_BRIDGE_TOKEN." % TOKEN_FILE,
                },
            },
        )
        return False

    def _send(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            pass


# --------------------------------------------------------------------------
# Add-in lifecycle
# --------------------------------------------------------------------------

def _load_token():
    try:
        with open(TOKEN_FILE, "r", encoding="utf-8") as handle:
            existing = handle.read().strip()
        if existing:
            return existing
    except OSError:
        pass
    token = secrets.token_hex(24)
    with open(TOKEN_FILE, "w", encoding="utf-8") as handle:
        handle.write(token)
    try:
        os.chmod(TOKEN_FILE, 0o600)
    except OSError:
        pass
    return token


def run(context):
    if _state.get("server") is not None:
        return

    app = adsk.core.Application.get()
    _state["app"] = app
    _state["token"] = _load_token()

    try:
        dispatcher = _Dispatcher()
        app.registerCustomEvent(EVENT_ID, dispatcher)
        _state["dispatcher"] = dispatcher
        _state["use_direct"] = False
    except Exception:
        # Older builds may not expose custom events; fall back to inline calls.
        _state["use_direct"] = True
        _state["lock"] = threading.RLock()

    try:
        server = ThreadingHTTPServer((HOST, PORT), _Handler)
    except OSError as exc:
        _reset_state()
        raise RuntimeError(
            "FusionBridge could not bind %s:%d (%s). Another process may be using the port; "
            "set FUSION_BRIDGE_PORT before launching Fusion to change it." % (HOST, PORT, exc)
        )

    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, name="FusionBridge", daemon=True)
    thread.start()
    _state["server"] = server
    _state["thread"] = thread
    print("[FusionBridge] listening on http://%s:%d (v%s)" % (HOST, PORT, VERSION))


def stop(context):
    server = _state.get("server")
    if server is not None:
        try:
            server.shutdown()
        except Exception:
            pass
        try:
            server.server_close()
        except Exception:
            pass
    dispatcher = _state.get("dispatcher")
    if dispatcher is not None:
        try:
            _state["app"].unregisterCustomEvent(EVENT_ID, dispatcher)
        except Exception:
            pass
    _reset_state()
    print("[FusionBridge] stopped")


def _reset_state():
    for key in list(_state.keys()):
        _state.pop(key, None)
