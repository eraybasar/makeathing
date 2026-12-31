// The printer link, against a printer made up here: same certificate, same language, no real machine.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import tls from 'node:tls';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(os.tmpdir(), 'makeathing-')); process.env.MAKEATHING_HOME = dir;
const { announced, glance, link, links, merge, packet, picture, spoolsIn, talk, unlink, unpacker } = await import('../src/link.js');
const SERIAL = '01P00TEST00001', CODE = '12345678';
const papers = (name, cn) => { const [key, cert] = ['key', 'crt'].map((e) => path.join(dir, `${name}.${e}`)); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', `/CN=${cn}`], { stdio: 'ignore' }); return { key: readFileSync(key), cert: readFileSync(cert) }; };
const mine = papers('mine', SERIAL), other = papers('other', 'someone-else'), again = papers('again', SERIAL);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3000, 7), Buffer.from([0xff, 0xd9])]);
const text = (b, at) => { const n = b.readUInt16BE(at); return [b.subarray(at + 2, at + 2 + n).toString(), at + 2 + n]; };
const heard = []; const up = [];
const printer = (paper, seen = {}) => new Promise((ok) => {
  const s = tls.createServer(paper, (c) => {
    c.on('error', () => {}); c.on('data', (d) => { seen.bytes = (seen.bytes ?? 0) + d.length; });
    c.on('data', unpacker(({ kind, body }) => {
      if (kind >> 4 === 1) { let at = 10, user, pass; [, at] = text(body, at); [user, at] = text(body, at); [pass] = text(body, at); c.write(packet(0x20, Buffer.from([0, user === 'bblp' && pass === CODE ? 0 : 5]))); }
      if (kind >> 4 === 8) c.write(packet(0x90, Buffer.from([0, 1, 0])));
      if (kind >> 4 === 3) { const [topic, at] = text(body, 0); heard.push([topic, JSON.parse(body.subarray(at))]); const say = (print) => { const t = Buffer.from(`device/${SERIAL}/report`), n = Buffer.alloc(2); n.writeUInt16BE(t.length); return packet(0x30, n, t, Buffer.from(JSON.stringify({ print }))); };
        const all = Buffer.concat([say({ gcode_state: 'RUNNING', subtask_name: 'Windmill', mc_percent: 40, layer_num: 12, total_layer_num: 100, mc_remaining_time: 75, nozzle_temper: 219.6, nozzle_target_temper: 220, bed_temper: 60, bed_target_temper: 60, nozzle_diameter: '0.4', ams: { ams: [{ id: '0', tray: [{ id: '0', tray_type: 'PLA', tray_color: 'F0A92EFF', tray_info_idx: 'GFA00', tray_sub_brands: 'PLA Basic', remain: 80 }, { id: '1' }, { id: '2', tray_type: 'PA', tray_color: 'ECEBE6FF', remain: -1 }] }] }, vt_tray: { id: '254', tray_type: '', tray_color: '00000000' } }), say({ mc_percent: 41, ams: { ams: [{ id: '0', tray: [{ id: '0', remain: 79 }, { id: '1' }, { id: '2' }] }] } })]);
        for (let i = 0; i < all.length; i += 97) c.write(all.subarray(i, i + 97)); }
    }));
  }); s.listen(0, '127.0.0.1', () => ok(s.address().port)); up.push(s);
});
const camera = (paper) => new Promise((ok) => { const s = tls.createServer(paper, (c) => { c.on('error', () => {}); c.once('data', (d) => { if (d.length !== 80 || d.readUInt32LE(0) !== 0x40 || d.subarray(48, 80).toString().replace(/\0+$/, '') !== CODE) return c.destroy(); const head = Buffer.alloc(16); head.writeUInt32LE(JPEG.length, 0); c.write(head); c.write(JPEG.subarray(0, 900)); setTimeout(() => c.write(JPEG.subarray(900)), 20); }); }); s.listen(0, '127.0.0.1', () => ok(s.address().port)); up.push(s); });
const until = async (fn) => { for (let i = 0; i < 100; i++) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 30)); } throw new Error('It never came.'); };
after(() => { for (const s of up) s.close(); setTimeout(() => process.exit(), 50).unref(); });

test('it is connected, says what it is doing, and is only ever asked to report', async () => {
  const to = { host: '127.0.0.1', serial: SERIAL.toLowerCase(), code: ` ${CODE} `, name: 'Bench', printer: 'Bambu Lab A1', ports: { talk: await printer(mine), look: await camera(mine) } };
  await assert.rejects(link({ ...to, code: '00000000' }), /did not accept this access code/); assert.deepEqual(links(), [], 'nothing is kept that did not work');
  assert.equal(await link(to), SERIAL); const l = await until(() => links().find((q) => q.now?.percent === 41)); assert.equal(l.open, true); assert.equal(l.camera, true); assert.doesNotMatch(JSON.stringify(l), new RegExp(CODE), 'the code stays here');
  const { at, ...now } = l.now; assert.deepEqual(now, { state: 'printing', job: 'Windmill', percent: 41, layer: 12, layers: 100, minutes: 75, nozzle: { now: 220, to: 220 }, bed: { now: 60, to: 60 }, chamber: null, tip: 0.4, trouble: 0, spools: [{ slot: 'A1', material: 'PLA', color: '#F0A92E', name: 'PLA Basic', id: 'GFA00', left: 79 }, { slot: 'A3', material: 'PA12', color: '#ECEBE6', name: 'PA', id: '', left: null }] });
  for (const [topic, body] of heard) { assert.equal(topic, `device/${SERIAL}/request`); assert.deepEqual(body, { pushing: { sequence_id: '0', command: 'pushall' } }); }
  if (process.platform !== 'win32') assert.equal(statSync(path.join(dir, 'links.json')).mode & 0o777, 0o600); assert.equal(JSON.parse(readFileSync(path.join(dir, 'loaded.json')))['Bambu Lab A1'].spools.length, 2);
  assert.deepEqual(await picture(SERIAL), JPEG); unlink(SERIAL); assert.deepEqual(links(), []); assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'loaded.json'))), {}); await assert.rejects(async () => picture(SERIAL), /not connected any more/);
});
test('the access code goes to no one but that printer', async () => {
  const seen = {}, at = await printer(other, seen); await assert.rejects(talk({ host: '127.0.0.1', serial: SERIAL, code: CODE, ports: { talk: at } }, { tell() {} }), /was not sent/); await assert.rejects(glance({ host: '127.0.0.1', serial: SERIAL, code: CODE, ports: { look: at } }), /was not sent/); assert.equal(seen.bytes, undefined);
  const { close, proof } = await talk({ host: '127.0.0.1', serial: SERIAL, code: CODE, ports: { talk: await printer(mine) } }, { tell() {} }); close(); await assert.rejects(talk({ host: '127.0.0.1', serial: SERIAL, code: CODE, proof, ports: { talk: await printer(again) } }, { tell() {} }), /another certificate than before/);
});
test('announcements, news in pieces and odd spools are understood', () => {
  assert.deepEqual(announced('NOTIFY * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nLocation: 192.168.1.20\r\nNT: urn:bambulab-com:device:3dprinter:1\r\nUSN: 01P00A000000001\r\nDevModel.bambu.com: C12\r\nDevName.bambu.com: Bench\r\n\r\n'), { serial: '01P00A000000001', host: '192.168.1.20', name: 'Bench', printer: 'Bambu Lab P1S' });
  assert.equal(announced('NOTIFY * HTTP/1.1\r\nLocation: http://192.168.1.1:80/\r\nNT: upnp:rootdevice\r\nUSN: uuid:router\r\n'), null);
  assert.deepEqual(merge({ a: 1, l: [{ id: '0', x: 1 }, { id: '1' }] }, { l: [{ id: '0', y: 2 }] }), { a: 1, l: [{ id: '0', x: 1, y: 2 }] });
  assert.deepEqual(spoolsIn({ ams: { ams: [{ id: '128', tray: [{ id: '0', tray_type: 'PETG', tray_color: '112233FF' }] }] }, vir_slot: [{ id: '254', tray_type: 'TPU', tray_color: 'FFFFFFFF' }, { id: '255' }] }).map((s) => [s.slot, s.material]), [['HT-1', 'PETG'], ['Holder 1', 'TPU']]);
});
