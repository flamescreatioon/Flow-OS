# fusion-360 — ZCode plugin

Connects ZCode to **Autodesk Fusion 360**: inspect the active design, sketch and
extrude, drive parameters, capture viewport screenshots and export STEP/STL —
all through a local bridge that runs inside Fusion.

## How it works

```
ZCode ──MCP (stdio)──> mcp/server.mjs ──HTTP 127.0.0.1:8765──> FusionBridge add-in ──> Fusion Python API
```

- `addin/FusionBridge/` is a Fusion add-in. It serves a token-guarded JSON-RPC
  endpoint and hands each request to Fusion's main thread with a custom event,
  because the Fusion API is not thread-safe.
- `mcp/` is a dependency-free Node MCP server (no packages to install) that
  exposes the tools and talks to the add-in.
- `skills/fusion-360/` describes the setup and working loop to the agent.

## Install

1. Add this plugin's marketplace in ZCode (**Plugin Marketplace → Add → Add
   Plugin Marketplace**, then paste `<workspace>/plugins`), install `fusion-360`,
   and start a new task so the MCP server loads.
2. Ask the agent to run `fusion_setup`, or copy `addin/FusionBridge/` into:
   - Windows: `%APPDATA%\Autodesk\Autodesk Fusion 360\API\AddIns\FusionBridge`
   - macOS: `~/Library/Application Support/Autodesk/Autodesk Fusion 360/API/AddIns/FusionBridge`
3. In Fusion 360: **Utilities → Add-Ins → FusionBridge → Run**.
4. Run `fusion_status` and expect `connected: true`.

## Security model

- The add-in binds to loopback only and rejects any request carrying an
  `Origin` header, so a browser page cannot drive CAD.
- Every request must present `X-Fusion-Token`, read from `.bridge-token` beside
  the add-in (created with `0600` permissions on first run). The token never
  travels over the network.
- `fusion_execute_python` is off unless Fusion is launched with
  `FUSION_BRIDGE_ALLOW_EVAL=1`.
- Requests are capped at 4 MB and 600 s.

## Environment variables

| Variable | Used by | Meaning |
|----------|---------|---------|
| `FUSION_BRIDGE_PORT` | both | Port to listen on/connect to (default 8765) |
| `FUSION_BRIDGE_TOKEN` | MCP | Override the token instead of reading the file |
| `FUSION_BRIDGE_TOKEN_FILE` | MCP | Read the token from a non-default path |
| `FUSION_ADDINS_DIR` | MCP | Override Fusion's AddIns directory (tests, custom installs) |
| `FUSION_BRIDGE_ALLOW_EVAL` | add-in | `1` enables `fusion_execute_python` |

## Verify (no Fusion required)

```bash
# MCP handshake, tool list, and the offline error path
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | node mcp/server.mjs

# Bridge transport: token, origin rejection, framing (Fusion API is stubbed)
python -I tests/test_bridge_transport.py
```

Neither check proves the Fusion API calls themselves; only a live Fusion session
does that (`fusion_status` returning `connected: true`).

## Notes

- Fusion must be running with a design open for most tools; the bridge starts
  when the add-in is run and stops when it is stopped.
- The add-in writes `.bridge-token` next to itself. Deleting it while Fusion
  runs invalidates the token until the add-in is stopped and started again.
- Not yet covered: fillets/chamfers/shells/patterns/lofts, joint creation,
  sketches on faces, and CAM.
