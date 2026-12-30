---
name: fusion-360
description: Inspect and drive Autodesk Fusion 360 from ZCode through the FusionBridge add-in — read the active design, create sketches and extrusions, change parameters, capture viewport screenshots, and export STEP/STL. Use when the user asks to look at, modify, or export a Fusion 360 model.
---

# Fusion 360

The plugin talks to Fusion 360 through **FusionBridge**, a small add-in running
inside Fusion that answers on `127.0.0.1:8765`. Every tool call is executed by
Fusion on its main thread, so it behaves like a user clicking in the app.

## 1. First-run setup (once per machine)

1. `fusion_setup` — copies the add-in into
   `%APPDATA%\Autodesk\Autodesk Fusion 360\API\AddIns\FusionBridge`.
2. In Fusion 360: **Utilities → Add-Ins → FusionBridge → Run**. Fusion prints
   `[FusionBridge] listening on http://127.0.0.1:8765` in the Text Commands pane.
   Tick *Run on Startup* if the user wants it always available.
3. `fusion_status` — must return `connected: true`.

If `fusion_status` says `connected: false`, read the `hint` field: it names the
exact step that is missing. Do not retry other tools before this succeeds.

## 2. Working loop

```
fusion_status          → confirm the connection and the active document
fusion_design_info     → components, bodies, sketches, parameters, bounding box
fusion_list_parameters → the design intent (prefer editing parameters over hard numbers)
...modelling call...
fusion_screenshot      → SEE the result, then decide what to do next
fusion_export          → STEP for CAD interchange, STL for printing, F3D for archive
```

Never report a modelling change as done without a screenshot of it. Screenshots
are returned inline as images.

## 3. Tools

| Tool | Purpose |
|------|---------|
| `fusion_status` | Connection, add-in version, active document, units |
| `fusion_setup` | Install/refresh the add-in into Fusion's AddIns folder |
| `fusion_list_documents` / `fusion_open_document` / `fusion_new_document` | Document management |
| `fusion_design_info` | Counts, components and overall bounding box |
| `fusion_list_parameters` / `fusion_set_parameter` | Read and drive design intent |
| `fusion_list_bodies` | Bodies with volume (cm³), area (cm²), size (cm) |
| `fusion_create_sketch` | Sketch on XY/XZ/YZ with lines, rectangles, circles |
| `fusion_extrude` | Extrude sketch profiles: newBody, join, cut, intersect, newComponent |
| `fusion_add_box` / `fusion_add_cylinder` | Parametric primitives (sketch + extrude, not a temp body) |
| `fusion_screenshot` | PNG of the viewport, returned inline |
| `fusion_export` | step, stl, obj, iges, sat, f3d |
| `fusion_save` | Save, or save-as to an absolute `.f3d` path |
| `fusion_execute_python` | Escape hatch, only when `FUSION_BRIDGE_ALLOW_EVAL=1` |

## 4. Units and coordinates

- Tool arguments use the **document's display unit** (usually mm). The add-in
  converts to Fusion's internal cm, so pass `distance: 120` in a millimetre
  document, not `12`.
- `fusion_list_bodies` reports Fusion's base units (cm/cm³/cm²), because that is
  what the API returns — say so if the user expects mm.
- Sketches are created on base planes of a component, in component space.
  Boxes are centred on the sketch plane; cylinders stand on it. `origin` moves
  the centre in XY before the sketch is built.
- `fusion_extrude` defaults to the **newest** sketch in the root component.
  Pass `sketchIndex` (returned by `fusion_create_sketch`) when a design has
  several sketches.
- `direction: "symmetric"` takes the **total** distance: Fusion measures a
  symmetric extent per side, so the add-in halves it. `fusion_add_box`'s `depth`
  is likewise the total thickness.
- Dimensions are not driven by named parameters unless you make them so; the
  box and cylinder helpers create plain numeric extrusions.

## 5. Safety

- These calls change the user's live document. Snapshot first
  (`fusion_screenshot`), prefer parameter edits over hard-coded sizes, and export
  before anything destructive.
- Do not send the next call while Fusion shows a modal dialog or an active
  command; the bridge times out instead of guessing. Ask the user to dismiss it.
- `fusion_save` without a path overwrites the user's document. Confirm before
  saving; prefer `fusion_export` for a non-destructive artefact.
- `fusion_execute_python` is disabled by default. Only suggest enabling it
  (`FUSION_BRIDGE_ALLOW_EVAL=1`) when the typed tools genuinely cannot express
  the operation, and show the user the code first.

## 6. Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| `BRIDGE_DOWN` | Add-in not running. Utilities → Add-Ins → Run. |
| `TOKEN_MISSING` | Add-in has never run. Run `fusion_setup`, then start it in Fusion. |
| `TOKEN_REJECTED` | Env token differs from the add-in's `.bridge-token`. Unset `FUSION_BRIDGE_TOKEN` or make them match. |
| `BRIDGE_TIMEOUT` | Fusion is busy or showing a dialog; the add-in answers on the main thread. |
| Port already in use | Start Fusion with `FUSION_BRIDGE_PORT=8766` and set the same variable for ZCode. |
| Fusion closed unexpectedly | The bridge dies with Fusion. Restart Fusion, recover the document, then Run the add-in again. |
| `No active document` | Call `fusion_open_document` or `fusion_new_document` first. |

## 7. Current limits

- Sketches are placed on base planes only; sketches on body faces and
  construction planes are not exposed yet.
- No fillet, chamfer, shell, pattern, loft or assembly-joint tools yet — use
  `fusion_execute_python` for those when it is enabled.
- One active document at a time: every call targets `app.activeDocument`.
