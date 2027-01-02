// A Bambu Lab printer on this network, looked at and never touched: what it is doing, what is loaded, a picture from its
// camera. It never starts, stops or changes a print. Our own small MQTT; the idea came from mitsuhiko's pi-3d-printing. Node only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import dgram from 'node:dgram';
import { isIP } from 'node:net';

const home = () => process.env.MAKEATHING_HOME ?? path.join(os.homedir(), '.makeathing'), book = () => path.join(home(), 'links.json');
const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
/** Only this person may read it: it holds access codes. */
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data, null, 1), { mode: 0o600 }); fs.renameSync(tmp, file); };
const kept = () => { const l = read(book(), []); return Array.isArray(l) ? l : []; };
const PORTS = { talk: 8883, look: 6000, hear: 2021 };

/** What printers call their own model when they announce themselves. */
const MODELS = { N1: 'A1 mini', N2S: 'A1', C11: 'P1P', C12: 'P1S', N7: 'P2S', BLP001: 'X1 Carbon', '3DPRINTERX1CARBON': 'X1 Carbon', O1D: 'H2D', O1S: 'H2S', O1C: 'H2C' };
export const modelOf = (code) => { const m = MODELS[String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')]; return m ? `Bambu Lab ${m}` : null; };
/** These send single pictures. The others send a video stream, which needs a program of its own to read. */
const PICTURES = ['A1 mini', 'A1', 'P1P', 'P1S'].map((m) => `Bambu Lab ${m}`);

/** An announcement a printer sends round: { serial, host, name, printer }, or null for anyone else's. */
export function announced(text) {
  const v = Object.fromEntries(String(text).split(/\r?\n/).map((l) => l.match(/^([\w.-]+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2].trim()])); if (!/bambulab/i.test(v.nt ?? '') && !v['devmodel.bambu.com']) return null;
  const host = (v.location ?? '').replace(/^\w+:\/\//, '').replace(/[:/].*$/, ''), serial = (v.usn ?? '').replace(/^uuid:/, '').split('::')[0]; if (!isIP(host) || !/^[\w-]{6,40}$/.test(serial)) return null;
  return { serial, host, name: (v['devname.bambu.com'] ?? '').slice(0, 60), printer: modelOf(v['devmodel.bambu.com']) };
}
/** Listen for printers for a while: they speak up every few seconds. until: a serial number, to stop as soon as it is heard. */
export const listen = (ms = 6000, { until, port = PORTS.hear } = {}) => new Promise((ok) => {
  const found = new Map(), ear = dgram.createSocket({ type: 'udp4', reuseAddr: true }); let ended = false; const end = () => { if (ended) return; ended = true; clearTimeout(timer); try { ear.close(); } catch { /* never opened */ } ok([...found.values()]); }, timer = setTimeout(end, ms);
  ear.on('error', end); ear.on('message', (m) => { const p = announced(m.toString('utf8')); if (!p) return; found.set(p.serial, p); if (p.serial === until) end(); });
  ear.bind(port, () => { try { ear.addMembership('239.255.255.250'); } catch { /* then only what is sent to everyone */ } });
});

/* ---------- the wire ---------- */
const word = (s) => { const b = Buffer.from(s), n = Buffer.alloc(2); n.writeUInt16BE(b.length); return Buffer.concat([n, b]); };
/** One MQTT 3.1.1 packet. */
export const packet = (kind, ...parts) => { const body = Buffer.concat(parts), size = []; let n = body.length; do { size.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return Buffer.concat([Buffer.from([kind, ...size]), body]); };
/** Takes bytes as they come and gives whole packets: { kind, body }. */
export function unpacker(give) {
  let rest = Buffer.alloc(0);
  return (chunk) => {
    rest = Buffer.concat([rest, chunk]);
    for (;;) { let size = 0, at = 1, step = 1, byte; do { if (at >= rest.length) return; byte = rest[at++]; size += (byte & 127) * step; step *= 128; } while (byte & 128 && at < 5); if (size > 8e6) throw new Error('That is not a printer talking.'); if (rest.length < at + size) return; const p = { kind: rest[0], body: rest.subarray(at, at + size) }; rest = rest.subarray(at + size); give(p); }
  };
}
/** Reports come in pieces: each says only what has changed. Lists are given whole, except that things with an id keep what is not repeated. */
export function merge(old, news) {
  if (Array.isArray(news)) return news.map((v) => (v && typeof v === 'object' && v.id != null && Array.isArray(old) ? merge(old.find((o) => o?.id === v.id), v) : v));
  if (!news || typeof news !== 'object') return news; const out = old && typeof old === 'object' && !Array.isArray(old) ? { ...old } : {}; for (const [k, v] of Object.entries(news)) if (k !== '__proto__') out[k] = merge(out[k], v); return out;
}
/** Opens a line that is only used once the printer has shown it is the one meant: its certificate carries its serial number, and stays the same. */
const open = ({ host, serial, proof }, port) => new Promise((ok, no) => {
  const s = tls.connect({ host, port, rejectUnauthorized: false, timeout: 8000 }), fail = (why) => { s.destroy(); no(new Error(why)); }; // a printer signs its own certificate, so it is checked here instead
  s.once('error', (e) => fail(e.code === 'ECONNREFUSED' ? 'The printer refused. Is it switched on, and is this its address?' : `No answer from ${host}. Is the printer on, and on the same network?`)); s.once('timeout', () => fail(`No answer from ${host}. Is the printer on, and on the same network?`));
  s.once('secureConnect', () => { const c = s.getPeerCertificate(); if (c?.subject?.CN !== serial) return fail('Something else answers at this address: its certificate is not this printer\'s. The access code was not sent.'); if (proof && c.fingerprint256 !== proof) return fail('This printer shows another certificate than before, so the access code was not sent. If you reset it or updated it, take it off here and connect it again.'); s.setTimeout(0); s.removeAllListeners('error'); ok({ socket: s, proof: c.fingerprint256 }); });
});

/* ---------- what it says ---------- */
const STATES = { IDLE: 'idle', FINISH: 'done', FAILED: 'failed', PAUSE: 'paused', RUNNING: 'printing', PREPARE: 'preparing', SLICING: 'preparing' };
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v), heat = (now, to) => (num(now) == null ? null : { now: Math.round(+now), to: Math.round(num(to) ?? 0) });
const PLASTIC = { PA: 'PA12', NYLON: 'PA12', 'PA6-CF': 'PA-CF', 'PAHT-CF': 'PA-CF', 'TPU-AMS': 'TPU' };
/** The spools in the printer: { slot, material, color, name, id, left }. slot: A1 to D4 in the changers, HT-1 in the drying ones, "Holder" for the one outside. */
export function spoolsIn(p) {
  const out = [], add = (t, slot) => { if (!t?.tray_type || !/^[\da-f]{6}/i.test(t.tray_color ?? '')) return; const kind = String(t.tray_type).toUpperCase().slice(0, 20), left = num(t.remain); out.push({ slot, material: PLASTIC[kind] ?? kind, color: `#${t.tray_color.slice(0, 6).toUpperCase()}`, name: String(t.tray_sub_brands || t.tray_type).slice(0, 40), id: String(t.tray_info_idx ?? '').slice(0, 20), left: left >= 0 ? left : null }); };
  for (const unit of p.ams?.ams ?? []) for (const t of unit?.tray ?? []) add(t, +unit.id >= 128 ? `HT-${+unit.id - 127}` : `${String.fromCharCode(65 + (+unit.id || 0))}${(+t.id || 0) + 1}`);
  const outside = [p.vir_slot ?? p.vt_tray].flat().filter(Boolean); outside.forEach((t, i) => add(t, outside.length > 1 ? `Holder ${i + 1}` : 'Holder')); return out;
}
export const summary = (p) => ({ state: STATES[p.gcode_state] ?? 'unknown', job: String(p.subtask_name ?? '').slice(0, 120), percent: num(p.mc_percent), layer: num(p.layer_num), layers: num(p.total_layer_num), minutes: num(p.mc_remaining_time), nozzle: heat(p.nozzle_temper, p.nozzle_target_temper), bed: heat(p.bed_temper, p.bed_target_temper), chamber: heat(p.chamber_temper, 0), tip: num(p.nozzle_diameter), spools: spoolsIn(p), trouble: (p.hms ?? []).length });

/** A line that stays open. tell(summary) with everything it says; end(why) when it is over. Gives { close, proof } once the printer let us in. */
export async function talk(to, { tell, end = () => {} }) {
  const { socket, proof } = await open(to, to.ports?.talk ?? PORTS.talk); let all = {}, beat, over = false;
  const stop = (why) => { if (over) return; over = true; clearInterval(beat); socket.destroy(); end(why); };
  return new Promise((ok, no) => {
    const wait = setTimeout(() => { stop('It did not answer.'); no(new Error('The printer answered, but would not talk. Restart it and try again.')); }, 9000);
    const got = unpacker(({ kind, body }) => {
      if (kind >> 4 === 2) { if (body[1]) { clearTimeout(wait); stop('refused'); no(new Error('The printer did not accept this access code. It is on the printer\'s own screen, under its network settings.')); return; } socket.write(packet(0x82, Buffer.from([0, 1]), word(`device/${to.serial}/report`), Buffer.from([0]))); }
      else if (kind >> 4 === 9) { clearTimeout(wait); if (body[2] === 128) { stop('refused'); no(new Error('The printer would not say what it is doing.')); return; } socket.write(packet(0x30, word(`device/${to.serial}/request`), Buffer.from(JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } })))); beat = setInterval(() => socket.write(packet(0xc0)), 25000); beat.unref(); ok({ proof, close: () => stop('closed') }); }
      else if (kind >> 4 === 3) { const n = body.readUInt16BE(0), qos = (kind >> 1) & 3; let said; try { said = JSON.parse(body.subarray(2 + n + (qos ? 2 : 0)).toString('utf8')); } catch { return; } if (said?.print && typeof said.print === 'object') { all = merge(all, said.print); tell(summary(all)); } }
    });
    socket.on('data', (d) => { try { got(d); } catch (e) { stop(e.message); no(e); } }); for (const e of ['error', 'close']) socket.on(e, () => { clearTimeout(wait); stop('The printer went away.'); no(new Error('The printer hung up. Check the access code and try again.')); });
    socket.write(packet(0x10, word('MQTT'), Buffer.from([4, 0xc2, 0, 60]), word(`makeathing-${process.pid}-${Date.now() % 1e6}`), word('bblp'), word(to.code)));
  });
}
/** One picture from the camera, as a JPEG. */
export async function glance(to) {
  const { socket } = await open(to, to.ports?.look ?? PORTS.look), hello = Buffer.alloc(80); hello.writeUInt32LE(0x40, 0); hello.writeUInt32LE(0x3000, 4); hello.write('bblp', 16, 32, 'ascii'); hello.write(to.code, 48, 32, 'ascii');
  return new Promise((ok, no) => {
    let got = Buffer.alloc(0); const done = (fn, v) => { clearTimeout(wait); socket.removeAllListeners(); socket.on('error', () => {}); socket.destroy(); fn(v); }, wait = setTimeout(() => done(no, new Error('No picture came from the camera.')), 8000);
    socket.on('data', (d) => { got = Buffer.concat([got, d]); if (got.length < 16) return; const size = got.readUInt32LE(0); if (!size || size > 5e6) return done(no, new Error('The camera sent something that is not a picture.')); if (got.length < 16 + size) return; const pic = got.subarray(16, 16 + size); if (pic[0] !== 0xff || pic[1] !== 0xd8) return done(no, new Error('The camera sent something that is not a picture.')); done(ok, Buffer.from(pic)); });
    for (const e of ['error', 'close']) socket.on(e, () => done(no, new Error('The camera hung up.'))); socket.write(hello);
  });
}

/* ---------- the printers someone connected ---------- */
const lines = new Map(), QUIET = 90000;
/** What is loaded, for whoever slices next: by the printer's model. */
const remember = (l, spools) => { const file = path.join(home(), 'loaded.json'), all = read(file, {}), old = all[l.printer], fresh = old && Date.now() - new Date(old.at) < 36e5; if (fresh && JSON.stringify(old.spools) === JSON.stringify(spools)) return; write(file, { ...all, [l.printer]: { at: new Date().toISOString(), spools } }); };
/** Its line, opened if there is none. Closes by itself when nobody has asked for a while. */
function lineTo(l) {
  let line = lines.get(l.serial); if (line) { line.asked = Date.now(); return line; }
  line = { asked: Date.now(), now: null, why: '', open: false }; lines.set(l.serial, line); const gone = (why) => { line.open = false; line.now = null; line.why = why === 'closed' ? '' : why; setTimeout(() => { if (lines.get(l.serial) === line) lines.delete(l.serial); }, 12000).unref(); };
  const start = async (to) => { const t = await talk(to, { tell: (s) => { line.now = { ...s, at: new Date().toISOString() }; remember(l, s.spools); }, end: gone }); if (lines.get(l.serial) !== line) { t.close(); return; } line.open = true; line.why = ''; line.close = t.close; const idle = setInterval(() => { if (Date.now() - line.asked > QUIET) t.close(); if (!line.open) clearInterval(idle); }, 15000); idle.unref(); };
  line.ready = start(l).catch(async (e) => { const [now] = (await listen(6000, { until: l.serial })).filter((p) => p.serial === l.serial && p.host !== l.host); if (!now) throw e; await start({ ...l, host: now.host }); write(book(), kept().map((q) => (q.serial === l.serial ? { ...q, host: now.host } : q))); }).catch((e) => gone(e.message)); // the router may have given it another address
  return line;
}
const known = (serial) => { const l = kept().find((q) => q.serial === serial); if (!l) throw new Error('This printer is not connected any more.'); return l; };
/** Every connected printer and what it is doing: { serial, name, printer, camera, open, why, now }. Never the access code. */
export const links = () => kept().map((l) => { const line = lineTo(l); return { serial: l.serial, name: l.name, printer: l.printer, camera: PICTURES.includes(l.printer), open: line.open, why: line.why, now: line.now }; });
/** Printers heard on the network that are not connected yet. */
export const nearby = async () => { const have = new Set(kept().map((l) => l.serial)); return (await listen()).filter((p) => !have.has(p.serial)); };
/** Connect one: tried first, kept only if it lets us in. printer: its model, as Makeathing calls it. */
export async function link({ host, serial, code, name = '', printer, ports }) {
  const to = { host: String(host ?? '').trim(), serial: String(serial ?? '').trim().toUpperCase(), code: String(code ?? '').trim(), ...(ports && { ports }) };
  if (!isIP(to.host)) throw new Error('The address looks like 192.168.1.20. It is on the printer\'s screen, under its network settings.'); if (!/^[A-Z\d-]{6,40}$/.test(to.serial)) throw new Error('The serial number is letters and digits, on the printer\'s screen and on its back.'); if (!/^[\x21-\x7e]{4,32}$/.test(to.code)) throw new Error('The access code is on the printer\'s screen, under its network settings.'); if (!printer) throw new Error('Say which printer it is.');
  const t = await talk(to, { tell: () => {} }); t.close(); lines.get(to.serial)?.close?.(); lines.delete(to.serial);
  write(book(), [...kept().filter((l) => l.serial !== to.serial), { ...to, name: String(name).trim().slice(0, 60), printer: String(printer).slice(0, 60), proof: t.proof }]); return to.serial;
}
export function unlink(serial) { const line = lines.get(serial); lines.delete(serial); line?.close?.(); const l = kept().find((q) => q.serial === serial); write(book(), kept().filter((q) => q.serial !== serial)); if (l && !kept().some((q) => q.printer === l.printer)) { const file = path.join(home(), 'loaded.json'), all = read(file, {}); delete all[l.printer]; write(file, all); } }
export const picture = (serial) => glance(known(serial));
