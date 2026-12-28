// A stand-in for ChatGPT: one page that shows the hosted viewer the way an app does, and prints what the agent
// would be told. For trying the hosted side with no app and no account.
//   node scripts/app.js [design folder] [--port 8790] [--strict] [--direct] [--also check,plan] [--at https://...]
// ChatGPT keeps its frames away from a server on this computer, so the viewer's files come through the app here too.
// --direct lets the frame fetch them itself, as it does from a server on the web.
// --at uses a server that is already running, such as the Cloudflare one, in place of its own.
// The viewer's frame gets the rules ChatGPT is seen to give it: WebAssembly, eval (OpenCascade's glue builds its calls
// with it) and blob scripts are allowed. --strict gives it the bare rules of the MCP Apps specification instead, under
// which no kernel can start: the viewer must then say so, to the person and to the agent.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startHost } from '../src/host.js';

const { values: o, positionals: [folder = 'examples/coat-hook'] } = parseArgs({ allowPositionals: true, options: { port: { type: 'string' }, strict: { type: 'boolean' }, direct: { type: 'boolean' }, also: { type: 'string' }, at: { type: 'string' } } });
const version = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version, port = +(o.port ?? 8790);
const makeathing = o.at ? { url: o.at, mcp: `${o.at}/mcp` } : await startHost({ version, port: 0 }), agent = new Client({ name: 'stand-in', version });
await agent.connect(new StreamableHTTPClientTransport(new URL(makeathing.mcp)));
const tools = (await agent.listTools()).tools, shows = tools.find((t) => t._meta?.ui?.resourceUri), frame = (await agent.readResource({ uri: shows._meta.ui.resourceUri })).contents[0];
const csp = frame._meta?.ui?.csp ?? {}, from = o.direct ? (csp.resourceDomains ?? []).join(' ') : '', to = o.direct ? (csp.connectDomains ?? []).join(' ') : '';
const RULES = o.strict
  ? `default-src 'none'; script-src 'self' 'unsafe-inline' ${from}; style-src 'self' 'unsafe-inline' ${from}; img-src 'self' data: ${from}; font-src 'self' ${from}; media-src 'self' data: ${from}; connect-src 'self' ${to}; frame-src 'none'; object-src 'none'; base-uri 'self'`
  : `default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' 'unsafe-eval' blob: ${from}; style-src 'self' 'unsafe-inline' ${from}; img-src 'self' data: blob: ${from}; font-src 'self' data: ${from}; media-src 'self' data: ${from}; connect-src 'self' ${to}; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'self'`;

// The app's side of the bridge, as the MCP Apps package gives it to hosts.
const bridge = (await build({ bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'warning', stdin: { resolveDir: process.cwd(), contents: `
  import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
  const view = document.querySelector('iframe'), log = document.querySelector('pre'), post = (path, body) => fetch(path, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json());
  const note = (kind, data) => { const text = JSON.stringify(data, (k, v) => (typeof v === 'string' && v.length > 400 ? v.slice(0, 80) + '… (' + v.length + ' characters)' : v), 1); log.textContent += kind + ' ' + text + '\\n\\n'; post('/heard', { kind, data }); };
  let mode = 'inline';
  const context = () => ({ theme: 'dark', displayMode: mode, availableDisplayModes: ['inline', 'fullscreen'], containerDimensions: mode === 'inline' ? { maxHeight: 720 } : { height: innerHeight }, platform: 'web' });
  const app = new AppBridge(null, { name: 'Stand-in app', version: '1' }, { serverTools: {}, serverResources: {}, logging: {}, openLinks: {}, downloadFile: {}, updateModelContext: { text: {}, image: {} }, message: { text: {}, image: {} } }, { hostContext: context() });
  app.oncalltool = (params) => post('/tool', params);
  app.onreadresource = (params) => post('/resource', params);
  app.onupdatemodelcontext = async (p) => { note('CONTEXT for the next turn:', p); return {}; };
  app.onmessage = async (p) => { note('MESSAGE as the person:', p); return {}; };
  app.ondownloadfile = async (p) => { for (const c of p.contents) { const a = Object.assign(document.createElement('a'), { href: 'data:application/octet-stream;base64,' + c.resource.blob, download: decodeURIComponent(c.resource.uri.split('/').pop()) }); a.click(); note('FILE', { name: a.download, size: c.resource.blob.length }); } return {}; };
  app.onsizechange = ({ height }) => { if (mode === 'inline' && height) view.style.height = height + 'px'; };
  app.onrequestdisplaymode = async ({ mode: asked }) => { mode = asked; document.body.classList.toggle('full', mode === 'fullscreen'); view.style.height = ''; app.sendHostContextChange(context()); return { mode }; };
  app.onloggingmessage = (p) => note('LOG', p);
  app.oninitialized = async () => { const call = await (await fetch('/call')).json(); note('TOOL build answered:', call.result.content); app.sendToolInput({ arguments: call.arguments }); app.sendToolResult(call.result); };
  await app.connect(new PostMessageTransport(view.contentWindow, view.contentWindow));
` } })).outputFiles[0].text;
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Stand-in app · Makeathing</title><link rel="icon" href="data:,"><style>body{margin:0;display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:16px;padding:16px;background:#15181a;color:#dfe5e3;font:14px/1.45 system-ui,sans-serif}iframe{width:100%;height:640px;border:0;border-radius:14px;background:#0c0e0f}pre{margin:0;white-space:pre-wrap;word-break:break-word;font-size:12px;max-height:92vh;overflow:auto}body.full{display:block;padding:0}body.full iframe{height:100vh;border-radius:0}body.full section{display:none}</style></head>
<body><iframe title="Makeathing" sandbox="allow-scripts allow-same-origin allow-downloads" src="http://localhost:${port}/frame"></iframe><section><p>What the agent is told (${o.strict ? 'bare specification rules' : 'the rules ChatGPT gives'}):</p><pre></pre></section><script type="module" src="/bridge.js"></script></body></html>`;

const heard = [], body = (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(JSON.parse(Buffer.concat(c).toString() || 'null'))); });
const json = (res, data) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data));
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE);
    if (u.pathname === '/bridge.js') return res.writeHead(200, { 'content-type': 'text/javascript' }).end(bridge);
    // The frame has an address of its own, as an app gives it, and the rules come with it.
    if (u.pathname === '/frame') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': RULES }).end(frame.text);
    if (u.pathname === '/call') { const args = { code: fs.readFileSync(path.join(folder, 'design.mjs'), 'utf8'), ...(o.also != null && { also: o.also.split(',').filter(Boolean) }) }; return json(res, { arguments: args, result: await agent.callTool({ name: shows.name, arguments: args }) }); }
    if (u.pathname === '/tool') { const call = await body(req); if (call.name === 'report') console.log(`viewer → server: ${call.arguments.kind}${call.arguments.failed ? ' FAILED' : ''}\n${call.arguments.text}\n(${call.arguments.pictures?.length ?? 0} picture${call.arguments.pictures?.length === 1 ? '' : 's'})\n`); return json(res, await agent.callTool(call)); }
    if (u.pathname === '/resource') return json(res, await agent.readResource(await body(req)));
    if (u.pathname === '/heard') { if (req.method === 'POST') { heard.push(await body(req)); return json(res, {}); } return json(res, heard); }
    res.writeHead(404).end();
  } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message })); }
}).listen(port, () => console.log(`Stand-in app: http://127.0.0.1:${port}   (${folder}, Makeathing at ${makeathing.mcp})\nOpen it in a browser. This window prints what the agent would be told.\n`));
