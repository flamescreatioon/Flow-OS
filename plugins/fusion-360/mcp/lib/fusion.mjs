/**
 * Client for the FusionBridge add-in running inside Fusion 360.
 *
 * The add-in listens on 127.0.0.1 only and requires the token it writes next to
 * its own Python file, so a token file on this machine is the shared secret.
 */
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const HERE = dirname(fileURLToPath(import.meta.url));
export const pluginRoot = resolve(HERE, "..", "..");

export class BridgeError extends Error {
  constructor(message, code = "BRIDGE_ERROR", hint = undefined) {
    super(message);
    this.name = "BridgeError";
    this.code = code;
    this.hint = hint;
  }
}

export function workspaceRoot() {
  return (
    process.env.ZCODE_WORKSPACE_ROOT ||
    process.env.ZCODE_PROJECT_DIR ||
    process.cwd()
  );
}

/** Resolve a user-supplied path against the workspace when it is relative. */
export function resolveUserPath(candidate) {
  const value = String(candidate ?? "").trim();
  if (!value) {
    throw new BridgeError("A file path is required.", "BAD_ARGUMENT");
  }
  return isAbsolute(value) ? value : resolve(workspaceRoot(), value);
}

export function bridgePort() {
  const raw = Number(process.env.FUSION_BRIDGE_PORT || 8765);
  return Number.isInteger(raw) && raw > 0 && raw < 65536 ? raw : 8765;
}

export function addInsDirectory() {
  if (process.env.FUSION_ADDINS_DIR) return process.env.FUSION_ADDINS_DIR;
  if (process.platform === "darwin") {
    return join(homedir(), "Library", "Application Support", "Autodesk", "Autodesk Fusion 360", "API", "AddIns");
  }
  const appData = process.env.APPDATA || join(homedir(), "AppData", "Roaming");
  return join(appData, "Autodesk", "Autodesk Fusion 360", "API", "AddIns");
}

function tokenPaths() {
  return [
    process.env.FUSION_BRIDGE_TOKEN_FILE,
    join(addInsDirectory(), "FusionBridge", ".bridge-token"),
    join(pluginRoot, "addin", "FusionBridge", ".bridge-token"),
  ].filter(Boolean);
}

export function resolveToken() {
  const fromEnv = process.env.FUSION_BRIDGE_TOKEN;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  for (const path of tokenPaths()) {
    try {
      const token = readFileSync(path, "utf8").trim();
      if (token) return token;
    } catch {
      // Missing or unreadable: try the next candidate.
    }
  }
  return null;
}

export function bridgeState() {
  const token = resolveToken();
  const installed = join(addInsDirectory(), "FusionBridge");
  return {
    port: bridgePort(),
    tokenSource: token ? (process.env.FUSION_BRIDGE_TOKEN ? "env" : tokenPaths().find((p) => existsSync(p))) : null,
    tokenPresent: Boolean(token),
    addinInstalled: existsSync(installed),
    addinPath: installed,
    addinsDirectory: addInsDirectory(),
  };
}

function connectionHint() {
  return [
    "FusionBridge is not answering on 127.0.0.1.",
    "In Fusion 360 open Utilities → Add-Ins, select FusionBridge and press Run.",
    "If the add-in is not listed, run the fusion_setup tool first.",
  ].join(" ");
}

/** POST one JSON-RPC request to the bridge and return its unwrapped result. */
export async function rpc(method, params = {}, { timeoutMs = 120000 } = {}) {
  const token = resolveToken();
  if (!token) {
    throw new BridgeError(
      "No Fusion bridge token found, so the add-in has probably never run.",
      "TOKEN_MISSING",
      "Run the fusion_setup tool, then in Fusion 360 open Utilities → Add-Ins and press Run for FusionBridge."
    );
  }

  const payload = JSON.stringify({
    id: randomUUID(),
    method,
    params,
    timeout: Math.max(5, Math.round(timeoutMs / 1000) - 10),
  });

  let response;
  try {
    response = await new Promise((resolveResponse, rejectResponse) => {
      const request = http.request(
        {
          host: "127.0.0.1",
          port: bridgePort(),
          path: "/rpc",
          method: "POST",
          timeout: timeoutMs,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload),
            "X-Fusion-Token": token,
          },
        },
        (incoming) => {
          const chunks = [];
          incoming.on("data", (chunk) => chunks.push(chunk));
          incoming.on("end", () => {
            resolveResponse({
              status: incoming.statusCode ?? 0,
              text: Buffer.concat(chunks).toString("utf8"),
            });
          });
        }
      );
      request.on("timeout", () => request.destroy(new Error("bridge timeout")));
      request.on("error", rejectResponse);
      request.end(payload);
    });
  } catch (error) {
    if (error instanceof BridgeError) throw error;
    if (/timeout/i.test(error?.message ?? "")) {
      throw new BridgeError(
        `Fusion did not answer within ${Math.round(timeoutMs / 1000)}s.`,
        "BRIDGE_TIMEOUT",
        "Fusion may be showing a dialog, recomputing, or busy with a command. Dismiss it and retry."
      );
    }
    throw new BridgeError(
      `Cannot reach FusionBridge on 127.0.0.1:${bridgePort()} (${error?.code ?? error?.message ?? "unknown error"}).`,
      "BRIDGE_DOWN",
      connectionHint()
    );
  }

  if (response.status === 401) {
    throw new BridgeError(
      "FusionBridge rejected the token.",
      "TOKEN_REJECTED",
      process.env.FUSION_BRIDGE_TOKEN
        ? "FUSION_BRIDGE_TOKEN does not match the token file beside the add-in. Unset it or copy the file's value."
        : "Delete the token file next to the add-in, then stop and run the add-in again, so both sides agree."
    );
  }
  if (response.status === 403) {
    throw new BridgeError("FusionBridge refused the request origin.", "ORIGIN_REJECTED");
  }
  if (response.status === 404) {
    throw new BridgeError("FusionBridge does not expose that endpoint.", "NOT_FOUND");
  }

  let body;
  try {
    body = JSON.parse(response.text);
  } catch {
    throw new BridgeError(
      `FusionBridge returned an unreadable response (HTTP ${response.status}).`,
      "BAD_RESPONSE"
    );
  }
  if (!body?.ok) {
    const detail = body?.error?.message ?? `HTTP ${response.status}`;
    const suffix = body?.error?.hint ? ` ${body.error.hint}` : "";
    throw new BridgeError(String(detail) + suffix, body?.error?.kind ?? "OPERATION_FAILED");
  }
  return body.result;
}

/** Copy the bundled add-in into Fusion's user AddIns folder. */
export async function installAddin() {
  const source = join(pluginRoot, "addin", "FusionBridge");
  if (!existsSync(source)) {
    throw new BridgeError(`Bundled add-in is missing at ${source}.`, "ADDIN_MISSING");
  }

  const destination = join(addInsDirectory(), "FusionBridge");
  await mkdir(destination, { recursive: true });

  const entries = await readdir(source, { withFileTypes: true });
  const copied = [];
  const preserved = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const target = join(destination, entry.name);
    if (entry.name === ".bridge-token" && existsSync(target)) {
      preserved.push(entry.name);
      continue;
    }
    await copyFile(join(source, entry.name), target);
    copied.push(entry.name);
  }

  let reachable = false;
  let reason = null;
  try {
    await rpc("status", {}, { timeoutMs: 3000 });
    reachable = true;
  } catch (error) {
    reason = error instanceof BridgeError ? error.message : String(error?.message ?? error);
  }

  return {
    installedPath: destination,
    copied,
    preserved,
    bridgeReachable: reachable,
    reachabilityMessage: reason,
    nextSteps: reachable
      ? ["The bridge already answers; nothing else is required."]
      : [
          "In Fusion 360 open Utilities → Add-Ins.",
          "Select FusionBridge in the Add-Ins tab and press Run.",
          "Fusion prints 'FusionBridge listening on http://127.0.0.1:8765' when it is ready.",
          "Then call fusion_status to confirm the connection.",
        ],
  };
}
