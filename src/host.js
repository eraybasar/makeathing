// Makeathing for apps that reach it over the web and show its viewer themselves: ChatGPT, Codex, Claude and others
// that take MCP Apps. This server runs no design code and no kernel. It hands out the viewer, and the person's own
// browser builds the design inside it. What the viewer found comes back here for the agent to read.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { mcp, Shown, TYPES, PIECE } from './hosted.js';
import { guide } from './guide.js';

const here = path.dirname(fileURLToPath(import.meta.url)), dist = path.join(here, '..', 'dist'), kernel = path.dirname(createRequire(import.meta.url).resolve('replicad-opencascadejs/wasm'));
// OpenCascade goes out as its makers publish it, straight from the package.
export const DIRS = (name) => (name.startsWith('replicad_') ? kernel : dist);

const packed = new Map();
/** One of the viewer's files, zipped once and kept. */
export const file = (name) => { if (!packed.has(name)) { const raw = fs.readFileSync(path.join(DIRS(name), name)); packed.set(name, { size: raw.length, gz: gzipSync(raw, { level: 6 }) }); } return packed.get(name); };

let mark;
/** This viewer's name: the version, and a mark of what is in it and of the frame it asks for here. Apps keep a page by its address, so a new viewer needs a new one. */
export const named = (version) => `${version}-${(mark ??= [path.join(here, 'hosted.js'), ...['start.js', 'widget.js', 'worker.js', 'app.css'].map((f) => path.join(dist, f))].reduce((h, f) => h.update(fs.readFileSync(f)), createHash('sha256')).digest('hex').slice(0, 8))}`;

/** Piece n of a file's zip, as text. */
const piece = (name, n) => { const f = file(name), pieces = Math.ceil(f.gz.length / PIECE); return n < pieces && { data: f.gz.subarray(n * PIECE, (n + 1) * PIECE).toString('base64'), pieces, size: f.size }; };

/** origin: the address the world reaches this server at, which the viewer fetches itself from. */
export async function startHost({ version, port = 8787, host = '127.0.0.1', origin, allow } = {}) {
  if (!fs.existsSync(path.join(dist, 'widget.js'))) throw new Error('The viewer is not built yet: run `npm run build` first.');
  const shown = new Shown(), start = fs.readFileSync(path.join(dist, 'start.js'), 'utf8'), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'x-size, mcp-session-id' };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), name = u.pathname.match(/^\/assets\/([\w.]+)$/)?.[1];
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
      if (name && Object.hasOwn(TYPES, name) && ['GET', 'HEAD'].includes(req.method)) {
        const f = file(name), zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), body = zip ? f.gz : fs.readFileSync(path.join(DIRS(name), name));
        res.writeHead(200, { ...cors, 'content-type': TYPES[name], 'content-length': body.length, 'x-size': f.size, vary: 'accept-encoding', 'cache-control': u.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache', 'cross-origin-resource-policy': 'cross-origin', 'x-content-type-options': 'nosniff', ...(zip && { 'content-encoding': 'gzip' }) }).end(req.method === 'HEAD' ? undefined : body); return;
      }
      if (u.pathname === '/mcp') {
        if (req.method !== 'POST') { res.writeHead(405, { ...cors, allow: 'POST', 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'This server keeps no sessions: POST each request.' }, id: null })); return; }
        for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
        const one = mcp({ version, name: named(version), origin: address, shown, start, guide: guide(), piece, ...(allow && { allow }) }), transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        res.on('close', () => { transport.close(); one.close(); }); await one.connect(transport); await transport.handleRequest(req, res); return;
      }
      if (u.pathname === '/' && req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(`Makeathing ${version}, for apps that show MCP Apps.\nMCP endpoint: ${address}/mcp\nhttps://github.com/eraybasar/makeathing\n`); return; }
      res.writeHead(404, cors).end();
    } catch (e) { if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32603, message: e.message }, id: null })); }
  });
  await new Promise((ok, no) => { server.on('error', no); server.listen(port, host, ok); });
  const address = (origin ?? `http://localhost:${server.address().port}`).replace(/\/+$/, '');
  return { url: address, mcp: `${address}/mcp`, shown, close: () => new Promise((ok) => { server.closeAllConnections?.(); server.close(ok); }) };
}
