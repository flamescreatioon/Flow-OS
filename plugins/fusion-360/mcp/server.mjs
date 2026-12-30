#!/usr/bin/env node
/**
 * MCP server for Autodesk Fusion 360.
 *
 * Speaks the Model Context Protocol over stdio and forwards tool calls to the
 * FusionBridge add-in, which owns all access to the Fusion API. Nothing is
 * written to stdout except protocol messages.
 */
import { createInterface } from "node:readline";

import { BridgeError } from "./lib/fusion.mjs";
import { findTool, tools } from "./lib/tools.mjs";

const PROTOCOL_VERSION = "2025-06-18";
const SERVER_INFO = { name: "fusion-360", title: "Fusion 360", version: "0.1.0" };

class RpcError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RpcError";
    this.code = code;
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function log(message) {
  process.stderr.write(`[fusion-360] ${message}\n`);
}

function toToolResult(value) {
  if (value && typeof value === "object" && value.image) {
    const content = [];
    if (value.text) content.push({ type: "text", text: value.text });
    content.push({
      type: "image",
      data: value.image.data,
      mimeType: value.image.mimeType ?? "image/png",
    });
    return { content };
  }
  const text = typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2);
  return { content: [{ type: "text", text }] };
}

async function callTool(params) {
  const name = params?.name;
  const tool = findTool(name);
  if (!tool) throw new RpcError(-32602, `Unknown tool: ${name}`);

  const args = params.arguments ?? {};
  try {
    return toToolResult(await tool.handler(args));
  } catch (error) {
    const message =
      error instanceof BridgeError
        ? error.hint
          ? `${error.message}\n\n${error.hint}`
          : error.message
        : (error?.message ?? String(error));
    log(`tool ${name} failed: ${message}`);
    return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
  }
}

async function handleRequest(message) {
  switch (message.method) {
    case "initialize":
      return {
        protocolVersion:
          typeof message.params?.protocolVersion === "string"
            ? message.params.protocolVersion
            : PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "Use fusion_status first. FusionBridge must be running inside Fusion 360; fusion_setup installs it when it is missing.",
      };
    case "ping":
      return {};
    case "tools/list":
      return {
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      };
    case "tools/call":
      return callTool(message.params);
    default:
      throw new RpcError(-32601, `Method not found: ${message.method}`);
  }
}

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  if (!message || typeof message !== "object") return;

  const isNotification = message.id === undefined || message.id === null;
  if (isNotification) {
    // notifications/initialized, notifications/cancelled, ... need no reply.
    return;
  }

  try {
    send({ jsonrpc: "2.0", id: message.id, result: await handleRequest(message) });
  } catch (error) {
    send({
      jsonrpc: "2.0",
      id: message.id,
      error: {
        code: error instanceof RpcError ? error.code : -32603,
        message: error?.message ?? "Internal error",
      },
    });
  }
}

const reader = createInterface({ input: process.stdin, crlfDelay: Infinity });
let queue = Promise.resolve();

reader.on("line", (line) => {
  queue = queue.then(() => handleLine(line)).catch((error) => log(`fatal: ${error?.message ?? error}`));
});

reader.on("close", () => {
  queue.finally(() => process.exit(0));
});

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
process.on("uncaughtException", (error) => {
  log(`uncaught: ${error?.stack ?? error}`);
  process.exit(1);
});
process.on("unhandledRejection", (error) => {
  log(`unhandled rejection: ${error?.stack ?? error}`);
});
