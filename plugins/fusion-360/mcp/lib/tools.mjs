/**
 * Tool definitions exposed to ZCode. Each handler either calls the bridge or
 * performs a local step (installing the add-in); all Fusion work happens in the
 * add-in on Fusion's main thread.
 */
import { readFileSync } from "node:fs";
import { bridgeState, BridgeError, installAddin, resolveUserPath, rpc } from "./fusion.mjs";

const MAX_INLINE_IMAGE_BYTES = 4 * 1024 * 1024;

function objectSchema(properties = {}, required = []) {
  return { type: "object", properties, required };
}

function numberProperty(description) {
  return { type: "number", description };
}

function stringProperty(description) {
  return { type: "string", description };
}

function pointProperty(description) {
  return {
    type: "array",
    description,
    items: { type: "number" },
    minItems: 2,
    maxItems: 2,
  };
}

function clampInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const COMPONENT_PROPERTY = stringProperty(
  "Component name to operate inside. Defaults to the root component."
);

const sketchEntitySchema = {
  type: "object",
  description:
    "One curve to add. {type:'line', start:[x,y], end:[x,y]} | {type:'rectangle', min:[x,y], max:[x,y]} | {type:'rectangle', origin:[x,y], width, height} | {type:'circle', center:[x,y], radius}. Coordinates use the document's display units.",
  properties: {
    type: { type: "string", enum: ["line", "rectangle", "rect", "circle"] },
    start: pointProperty("[x, y]"),
    end: pointProperty("[x, y]"),
    min: pointProperty("Lower-left corner [x, y]"),
    max: pointProperty("Upper-right corner [x, y]"),
    origin: pointProperty("Rectangle lower-left corner [x, y]"),
    width: numberProperty("Rectangle width"),
    height: numberProperty("Rectangle height"),
    center: pointProperty("Circle centre [x, y]"),
    radius: numberProperty("Circle radius"),
  },
  required: ["type"],
};

export const tools = [
  {
    name: "fusion_status",
    description:
      "Check the Fusion 360 connection. Reports the add-in version, active document, design units, whether Python execution is enabled, and — when the bridge is down — the setup steps to fix it. Call this before any other Fusion tool.",
    inputSchema: objectSchema({}),
    handler: async () => {
      try {
        const status = await rpc("status", {}, { timeoutMs: 15000 });
        return { connected: true, ...status };
      } catch (error) {
        if (!(error instanceof BridgeError)) throw error;
        return {
          connected: false,
          code: error.code,
          message: error.message,
          hint: error.hint ?? null,
          state: bridgeState(),
        };
      }
    },
  },
  {
    name: "fusion_setup",
    description:
      "Install the FusionBridge add-in into Fusion 360's user AddIns folder and report whether the bridge is reachable. Run once per machine, then enable it in Fusion (Utilities → Add-Ins → FusionBridge → Run). Safe to re-run after updating the plugin.",
    inputSchema: objectSchema({}),
    handler: async () => installAddin(),
  },
  {
    name: "fusion_list_documents",
    description:
      "List documents currently open in Fusion 360 with their file paths and which one is active.",
    inputSchema: objectSchema({}),
    handler: async () => rpc("documents", {}, { timeoutMs: 30000 }),
  },
  {
    name: "fusion_open_document",
    description:
      "Open a local .f3d/.f3z/.step file in Fusion 360 and make it active.",
    inputSchema: objectSchema(
      { path: stringProperty("Absolute path, or a path relative to the workspace.") },
      ["path"]
    ),
    handler: async (args) =>
      rpc("open_document", { path: resolveUserPath(args.path) }, { timeoutMs: 180000 }),
  },
  {
    name: "fusion_new_document",
    description: "Create a new empty Fusion design document and make it active.",
    inputSchema: objectSchema({}),
    handler: async () => rpc("new_document", {}, { timeoutMs: 60000 }),
  },
  {
    name: "fusion_design_info",
    description:
      "Summarise the active design: component, body, sketch, parameter and timeline counts, plus the overall bounding box. Use it to understand a document before modifying it.",
    inputSchema: objectSchema({}),
    handler: async () => rpc("design_info", {}, { timeoutMs: 60000 }),
  },
  {
    name: "fusion_list_parameters",
    description:
      "List every model and user parameter in the active design with expression, value, unit and comment.",
    inputSchema: objectSchema({}),
    handler: async () => rpc("parameters", {}, { timeoutMs: 60000 }),
  },
  {
    name: "fusion_set_parameter",
    description:
      "Set a design parameter by expression, e.g. name 'PlateWidth', expression '120 mm' or 'PlateWidth * 2'. Fusion recomputes the model immediately.",
    inputSchema: objectSchema(
      {
        name: stringProperty("Exact parameter name."),
        expression: stringProperty("New expression, including units when needed (e.g. '85 mm')."),
      },
      ["name", "expression"]
    ),
    handler: async (args) =>
      rpc("set_parameter", { name: args.name, expression: args.expression }, { timeoutMs: 90000 }),
  },
  {
    name: "fusion_list_bodies",
    description:
      "List every solid body in the active design with component, visibility, volume, surface area and bounding-box size. Values are in Fusion's base units (cm, cm³, cm²).",
    inputSchema: objectSchema({}),
    handler: async () => rpc("bodies", {}, { timeoutMs: 60000 }),
  },
  {
    name: "fusion_create_sketch",
    description:
      "Create a sketch on a base construction plane (XY, XZ or YZ) and optionally add lines, rectangles and circles in one call. Coordinates use the document's display units. Returns the sketch index for fusion_extrude.",
    inputSchema: objectSchema(
      {
        plane: { type: "string", enum: ["XY", "XZ", "YZ"], description: "Base plane for the sketch." },
        name: stringProperty("Optional sketch name."),
        component: COMPONENT_PROPERTY,
        entities: {
          type: "array",
          description: sketchEntitySchema.description,
          items: sketchEntitySchema,
        },
      },
      ["plane"]
    ),
    handler: async (args) => rpc("sketch", args, { timeoutMs: 90000 }),
  },
  {
    name: "fusion_extrude",
    description:
      "Extrude the profiles of a sketch in the active design. Defaults to the newest sketch in the root component and all of its closed profiles.",
    inputSchema: objectSchema(
      {
        distance: numberProperty(
          "Extrusion distance in document display units. Must be non-zero. For direction 'symmetric' this is the total, split across the sketch plane."
        ),
        direction: {
          type: "string",
          enum: ["positive", "negative", "symmetric"],
          description: "Default 'positive'.",
        },
        operation: {
          type: "string",
          enum: ["newBody", "join", "cut", "intersect", "newComponent"],
          description: "Feature operation. Default 'newBody'.",
        },
        sketchIndex: { type: "integer", description: "Sketch index within the component. Defaults to the newest sketch." },
        profileIndices: {
          type: "array",
          items: { type: "integer" },
          description: "Profile indexes to extrude. Defaults to all closed profiles.",
        },
        component: COMPONENT_PROPERTY,
      },
      ["distance"]
    ),
    handler: async (args) => rpc("extrude", args, { timeoutMs: 120000 }),
  },
  {
    name: "fusion_add_box",
    description:
      "Add a parametric box (sketch + extrude) centred on the XY plane. Width, height and depth use document display units.",
    inputSchema: objectSchema(
      {
        width: numberProperty("Size along X."),
        height: numberProperty("Size along Y."),
        depth: numberProperty("Total thickness along Z, centred on the sketch plane."),
        origin: pointProperty("Centre in XY [x, y]. Defaults to [0, 0]."),
        component: COMPONENT_PROPERTY,
      },
      ["width", "height", "depth"]
    ),
    handler: async (args) => rpc("box", args, { timeoutMs: 120000 }),
  },
  {
    name: "fusion_add_cylinder",
    description:
      "Add a parametric cylinder (sketch + extrude) standing on the XY plane. Diameter and height use document display units.",
    inputSchema: objectSchema(
      {
        diameter: numberProperty("Cylinder diameter."),
        height: numberProperty("Cylinder height."),
        origin: pointProperty("Base centre in XY [x, y]. Defaults to [0, 0]."),
        component: COMPONENT_PROPERTY,
      },
      ["diameter", "height"]
    ),
    handler: async (args) => rpc("cylinder", args, { timeoutMs: 120000 }),
  },
  {
    name: "fusion_screenshot",
    description:
      "Save a PNG of the Fusion viewport and return it inline so you can inspect the model visually. Use it after every modelling change and before reporting a result.",
    inputSchema: objectSchema(
      {
        path: stringProperty("PNG output path (absolute, or relative to the workspace)."),
        width: { type: "integer", description: "Pixel width, default 1400." },
        height: { type: "integer", description: "Pixel height, default 900." },
        fit: { type: "boolean", description: "Frame the whole model before capture. Default true." },
      },
      ["path"]
    ),
    handler: async (args) => {
      const path = resolveUserPath(args.path);
      const width = clampInteger(args.width, 1400, 64, 4000);
      const height = clampInteger(args.height, 900, 64, 4000);
      const result = await rpc(
        "screenshot",
        { path, width, height, fit: args.fit !== false },
        { timeoutMs: 120000 }
      );
      const image = readFileSync(path);
      if (image.byteLength > MAX_INLINE_IMAGE_BYTES) {
        return {
          text: `Saved ${path} (${width}x${height}, ${image.byteLength} bytes) — too large to return inline.`,
          ...result,
        };
      }
      return {
        text: `Saved ${path} (${width}x${height}).`,
        image: { mimeType: "image/png", data: image.toString("base64") },
        bytes: image.byteLength,
      };
    },
  },
  {
    name: "fusion_export",
    description:
      "Export the active design (or one body) to STEP, STL, OBJ, IGES, SAT or F3D. Writes to disk and reports the file size.",
    inputSchema: objectSchema(
      {
        path: stringProperty("Output path (absolute, or relative to the workspace)."),
        format: {
          type: "string",
          enum: ["step", "stl", "obj", "iges", "sat", "f3d"],
          description: "Default 'step'.",
        },
        body: stringProperty("Export only this body. Required for OBJ."),
      },
      ["path"]
    ),
    handler: async (args) =>
      rpc(
        "export",
        { path: resolveUserPath(args.path), format: args.format ?? "step", body: args.body },
        { timeoutMs: 180000 }
      ),
  },
  {
    name: "fusion_save",
    description:
      "Save the active document. With a path, saves a copy there; without one, saves to the document's existing cloud/local location (which must already exist).",
    inputSchema: objectSchema({
      path: stringProperty("Optional .f3d path for a save-as."),
    }),
    handler: async (args) =>
      rpc("save", args.path ? { path: resolveUserPath(args.path) } : {}, { timeoutMs: 120000 }),
  },
  {
    name: "fusion_execute_python",
    description:
      "Run Python inside Fusion with adsk, app, design in scope, returning the variable 'result'. Disabled unless Fusion was started with FUSION_BRIDGE_ALLOW_EVAL=1; prefer the typed tools when they cover the task.",
    inputSchema: objectSchema(
      { code: stringProperty("Python source. Assign the value to return to 'result'.") },
      ["code"]
    ),
    handler: async (args) => rpc("execute_python", { code: args.code }, { timeoutMs: 180000 }),
  },
];

export function findTool(name) {
  return tools.find((tool) => tool.name === name) ?? null;
}
