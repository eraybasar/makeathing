// The hosted server on Cloudflare. Cloudflare hands out the viewer's files by itself; this answers the agents. Each design
// on show has a small store of its own, which forgets it after half an hour. No design code runs here either.
import { DurableObject } from 'cloudflare:workers';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { mcp, Design, gone, newId, LIFE } from '../hosted.js';
import { version, name, start, guide, files } from 'built'; // put together by scripts/cloud.js

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-expose-headers': 'mcp-session-id' };
const plain = (text, status = 200) => new Response(text, { status, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' } });

/** The store of one design: what its viewer said. Kept on disk, as Cloudflare may put it to sleep between two calls. */
export class Store extends DurableObject {
  async design() { if (!this.held) { const all = await this.ctx.storage.list(), wanted = all.get('wanted'); if (!wanted) return null; this.held ??= new Design(wanted, [...all].filter(([k]) => k.startsWith('said:')).map(([k, r]) => [k.slice(5), r])); } return this.held; }
  async open(wanted) { this.held = new Design(wanted); await this.ctx.storage.put('wanted', wanted); await this.ctx.storage.setAlarm(Date.now() + LIFE); }
  // null when there is no such design: nothing is stored for an id nobody was given.
  async tell(kind, report) { const d = await this.design(); if (!d) return null; d.tell(kind, report); await this.ctx.storage.put(`said:${kind}`, d.said.get(kind)); return true; }
  async heard(seconds) { return (await this.design())?.heard(seconds) ?? null; }
  async alarm() { this.held = null; await this.ctx.storage.deleteAll(); }
}

/** The designs on show, wherever their stores are. */
const board = (env) => {
  const at = (id) => env.STORE.get(env.STORE.idFromName(id)), there = (id, r) => { if (!r) throw gone(id); return r; };
  return { add: async (wanted) => { const id = newId(); await at(id).open(wanted); return id; }, tell: async (id, kind, report) => { there(id, await at(id).tell(kind, report)); }, heard: async (id, seconds) => there(id, await at(id).heard(seconds)) };
};

export default {
  async fetch(req, env) {
    const u = new URL(req.url), origin = env.ORIGIN || u.origin;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (u.pathname === '/mcp') {
      if (req.method !== 'POST') return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'This server keeps no sessions: POST each request.' }, id: null }), { status: 405, headers: { ...CORS, allow: 'POST', 'content-type': 'application/json' } });
      // Many people reach us from one address of their app's, so the app's own nameless mark for a person counts first, then the design, and the address last.
      const allow = async (who, a) => (await env.LIMIT.limit({ key: who ?? a?.id ?? req.headers.get('cf-connecting-ip') ?? 'someone' })).success;
      const piece = async (file, n) => { const f = files[file]; if (n >= f.pieces) return null; const r = await env.ASSETS.fetch(new URL(`/pieces/${file}/${n}.txt`, u)); if (!r.ok) return null; return { data: await r.text(), ...f }; };
      const server = mcp({ version, name, origin, shown: board(env), start, guide, piece, allow }), transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await server.connect(transport); const r = await transport.handleRequest(req), headers = new Headers(r.headers); for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
      return new Response(r.body, { status: r.status, headers });
    }
    // OpenAI asks for this to see that the address is ours.
    if (u.pathname === '/.well-known/openai-apps-challenge' && env.OPENAI_APPS_CHALLENGE) return plain(env.OPENAI_APPS_CHALLENGE);
    if (u.pathname === '/') return plain(`Makeathing ${version}, for apps that show MCP Apps.\nMCP endpoint: ${origin}/mcp\nhttps://makeathing.ai\n`);
    return plain('Not found', 404);
  },
};
