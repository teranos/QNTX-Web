#!/usr/bin/env bun
/**
 * Development server with live reload for frontend development
 * Proxies API calls to the Go backend and serves frontend with hot reload
 */

import { parse as parseToml } from "smol-toml";
import { readFileSync, existsSync } from "fs";
import { join, extname } from "path";
import { resolveBackend, pageBackendUrl, resolveCredential, resolveOrigin, resolveDevPluginDirs, backendHeaders, dropSetCookie, backendWsUrl, isBackendPath } from "./dev-proxy";
import { build, setupWatcher, findAvailablePort, reloadStream, RELOAD_PATH, RELOAD_SCRIPT, lightPink, pink, darkPink, reset, dim } from "./dev-build";

// Read am.toml configuration
interface AmConfig {
    server?: {
        port?: number;
        frontend_port?: number;
    };
}

// A node's am.toml says its ports. QNTX_AM_TOML names it; without that, one
// here is read, and without that the defaults below stand.
function readAmConfig(): AmConfig {
    const configPath = process.env.QNTX_AM_TOML || "am.toml";
    if (existsSync(configPath)) {
        try {
            const tomlContent = readFileSync(configPath, "utf-8");
            return parseToml(tomlContent) as AmConfig;
        } catch (error: unknown) {
            console.error(`Failed to parse am.toml: ${error}`);
        }
    }
    return {};
}

const config = readAmConfig();

// Configuration
// Port precedence: ENV > am.toml > defaults (issue #272)
const BACKEND_PORT = parseInt(
    process.env.BACKEND_PORT ||
    process.env.QNTX_SERVER_PORT ||
    String(config.server?.port || 8770),
    10
);
const BACKEND = resolveBackend(process.env, BACKEND_PORT);
const BACKEND_URL = BACKEND.url;  // Go backend, here or on a deployed node

// Carried by the dev server because the browser cannot carry it — see README.

// ~/.qntx/key is this machine's key, and ground and the CLI already sign with
// it. Signing with it here too is what makes `bun run dev` against a deployed
// node work without being handed a credential.
function heldKey(): string {
    const path = join(process.env.HOME || '', '.qntx', 'key');
    if (!existsSync(path)) {
        console.error(`dev: no key at ${path}: ground code login keeps one`);
        return '';
    }
    try {
        return readFileSync(path, 'utf-8').trim();
    } catch (err) {
        console.error(`dev: ${path} exists but could not be read:`, err);
        return '';
    }
}

const BACKEND_CREDENTIAL = resolveCredential(process.env, heldKey(), new URL(BACKEND_URL).origin);

// An anonymous relay renders every page signed out, and looks from the browser
// exactly like a node that refused you.
if (BACKEND.isRemote && !BACKEND_CREDENTIAL.seed && !BACKEND_CREDENTIAL.session) {
    console.error(`dev: relaying to ${BACKEND_URL} with no credential — the node will answer as if signed out`);
}

// Empty forwards the browser's own origin, which allowed_origins already covers.
const BACKEND_ORIGIN = resolveOrigin(process.env);

// A plugin's UI is developed in its own repo, against this page, before it is ever installed.
const DEV_PLUGIN_DIRS = resolveDevPluginDirs(process.env);
const DEV_PLUGIN_TYPES: Record<string, string> = {
    ".js": "application/javascript",
    ".css": "text/css",
    ".map": "application/json",
};
const DEV_PORT_START = parseInt(
    process.env.FRONTEND_PORT ||
    String(config.server?.frontend_port || 8820),
    10
);  // Preferred development server port
const DEV_PORT_MAX = DEV_PORT_START + 10;     // Try up to 10 ports above start
// 「[Opus 5.6] The address the page is served at; every address of the machine where none is named. The relay signs」
// 「[Opus 5.6] with the key this machine keeps, for whoever reaches it.」
const HOST = process.env.FRONTEND_HOST || undefined;

// One browser socket, the socket it is relayed onto, and what arrived early.
interface WsRelay {
    path: string;
    origin: string;
    upstream?: WebSocket;
    pending?: (string | Uint8Array)[];
}

// Says which credential is in play without printing it.
function credentialLabel(): string {
    if (BACKEND_CREDENTIAL.seed) return "~/.qntx/key (signed)";
    if (BACKEND_CREDENTIAL.session) return "QNTX_SESSION (cookie)";
    return "nothing — the node will refuse anything it gates";
}

// Find available port and create development server
async function startServer() {
    // Find available port
    const port = await findAvailablePort(DEV_PORT_START, DEV_PORT_MAX);

    if (port !== DEV_PORT_START) {
        console.log(`${pink}Port ${DEV_PORT_START} in use, using port ${port} instead${reset}`);
    }

    const server = Bun.serve({
        port,
        hostname: HOST,

        async fetch(req, srv) {
            const url = new URL(req.url);

            // fetch() cannot proxy an upgrade: it is accepted here, and a
            // second socket is opened to the backend carrying the credential.
            if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
                const relay: WsRelay = {
                    path: url.pathname + url.search,
                    origin: req.headers.get("origin") || `http://localhost:${port}`,
                };
                if (srv.upgrade(req, { data: relay })) {
                    return undefined as unknown as Response;
                }
                return new Response(`WebSocket upgrade failed for ${url.pathname}`, { status: 400 });
            }

            // Server-Sent Events endpoint for live reload
            if (url.pathname === RELOAD_PATH) {
                return reloadStream(req);
            }

            // A named plugin's files come from its directory, ahead of qntx-plugins and the node.
            if (url.pathname.startsWith("/api/") && DEV_PLUGIN_DIRS.size > 0) {
                const parts = url.pathname.split("/"); // ["", "api", plugin, file]
                const dir = parts.length === 4 ? DEV_PLUGIN_DIRS.get(parts[2]) : undefined;
                if (dir) {
                    const file = parts[3];
                    const type = DEV_PLUGIN_TYPES[extname(file)];
                    const filePath = join(dir, file);
                    if (type && existsSync(filePath)) {
                        console.log(`${pink}[plugin-dev] Serving ${filePath}${reset}`);
                        return new Response(Bun.file(filePath), {
                            headers: { "Content-Type": type },
                        });
                    }
                }
            }

            // Proxy API requests to backend
            if (isBackendPath(url.pathname)) {
                const backendUrl = `${BACKEND_URL}${url.pathname}${url.search}`;
                try {
                    const response = await fetch(backendUrl, {
                        method: req.method,
                        headers: backendHeaders(req.headers, BACKEND_CREDENTIAL, BACKEND_ORIGIN),
                        body: req.body,
                        redirect: "manual",
                    });
                    return dropSetCookie(response);
                } catch (error) {
                    console.error(`${darkPink}Proxy error: ${req.method} ${url.pathname} -> ${backendUrl}${reset}`, error);
                    return new Response(`Backend unavailable at ${backendUrl}`, { status: 503 });
                }
            }

            // Serve static files from dist
            if (url.pathname === "/" || url.pathname === "") {
                const html = await Bun.file("dist/index.html").text();
                // A relayed node is never named to the browser: backendUrl()
                // falls back to this origin, so the credential stays on the hop.
                const backendScript = BACKEND.isRemote
                    ? ""
                    : `<script>window.__BACKEND_URL__ = "${pageBackendUrl(BACKEND, url)}";</script>`;
                // The Go binary serves this same file without it, so nothing
                // gated on this can reach a deployment.
                const devScript = `<script>window.__DEV__ = true;</script>`;
                // The page is told which plugins live here, and probes those with the node's.
                const devPluginsScript = DEV_PLUGIN_DIRS.size > 0
                    ? `<script>window.__DEV_PLUGINS__ = ${JSON.stringify([...DEV_PLUGIN_DIRS.keys()])};</script>`
                    : "";
                const modifiedHtml = html.replace(
                    "</head>",
                    `${devScript}${backendScript}${devPluginsScript}
                    </head>`
                ).replace(
                    "</body>",
                    `${RELOAD_SCRIPT}
                    </body>`
                );
                return new Response(modifiedHtml, {
                    headers: { "Content-Type": "text/html" }
                });
            }

            // Serve other static files
            const filePath = "dist" + url.pathname;
            const file = Bun.file(filePath);

            if (await file.exists()) {
                return new Response(file);
            }

            const absolutePath = join(import.meta.dir, filePath);
            console.error(`${darkPink}404: File not found${reset}`);
            console.error(`${dim}  URL: ${url.pathname}${reset}`);
            console.error(`${dim}  Path: ${absolutePath}${reset}`);

            return new Response("Not Found", { status: 404 });
        },

        websocket: {
            open(ws) {
                const path = (ws.data as { path: string }).path;
                const target = backendWsUrl(BACKEND_URL, path);
                const upstream = new WebSocket(target, {
                    headers: backendHeaders(
                        new Headers({ Origin: (ws.data as WsRelay).origin }),
                        BACKEND_CREDENTIAL,
                        BACKEND_ORIGIN,
                    ),
                } as unknown as string[]);

                const pending: (string | Uint8Array)[] = [];
                const state = ws.data as WsRelay;
                state.upstream = upstream;
                state.pending = pending;

                upstream.addEventListener("open", () => {
                    for (const message of pending) {
                        upstream.send(message);
                    }
                    pending.length = 0;
                });
                upstream.addEventListener("message", (event: MessageEvent) => {
                    ws.send(event.data);
                });
                upstream.addEventListener("close", (event: CloseEvent) => {
                    ws.close(event.code >= 1000 && event.code <= 4999 ? event.code : 1011, event.reason);
                });
                // What the upstream said, not that it said something. A relay
                // that prints only the path it failed on is a relay nobody can
                // debug, and this one repeated eighteen times saying nothing.
                upstream.addEventListener("error", (event: Event) => {
                    const said = (event as ErrorEvent).message || (event as ErrorEvent).error || event.type;
                    console.error(`${darkPink}WS relay error: ${path} -> ${target}: ${said}${reset}`);
                    ws.close(1011, `relay to ${target} failed: ${said}`);
                });
            },

            message(ws, message) {
                const state = ws.data as WsRelay;
                if (state.upstream?.readyState === WebSocket.OPEN) {
                    state.upstream.send(message);
                    return;
                }
                state.pending?.push(message);
            },

            close(ws) {
                (ws.data as WsRelay).upstream?.close();
            },
        },
    });

    console.log(`${lightPink}Dev server: http://localhost:${port}${reset}`);
    console.log(`${lightPink}Backend: ${BACKEND_URL}${BACKEND.isRemote ? " (relayed)" : ""}${reset}`);
    if (BACKEND.isRemote) {
        console.log(`${dim}Presenting: ${credentialLabel()}${reset}`);
    }
    if (DEV_PLUGIN_DIRS.size > 0) {
        const listed = [...DEV_PLUGIN_DIRS].map(([name, dir]) => `${name} <- ${dir}`).join(", ");
        console.log(`${lightPink}Dev plugins: ${listed}${reset}`);
    }
    void server;
}

// "Mycelia owned in the way that Mycelia will update itself, and the rest without needing the rest"
// 「[Opus 5.5] A tree mycelia puts (ci/built.nix) holds dist/ built and this server compiled:」
// 「[Opus 5.5] QNTX_WEB_BUILT says so, and nothing is built or watched.」
if (!process.env.QNTX_WEB_BUILT) {
    // Initial build
    await build();

    // Setup file watcher
    setupWatcher();
}

// Start server
await startServer();
