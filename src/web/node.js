// What the few Node calls in the shared code come to in a browser. The bundle puts these in their place.
import { zlibSync } from 'fflate';

export const deflateSync = (bytes) => zlibSync(bytes);

/** Only as much of Node's Buffer as the picture and the codec use. */
export class Buffer extends Uint8Array {
  static alloc(n) { return new Buffer(n); }
  static from(v, at = 0, length) { return typeof v === 'string' ? new Buffer(new TextEncoder().encode(v)) : v instanceof ArrayBuffer ? new Buffer(v, at, length ?? v.byteLength - at) : new Buffer(v); }
  static concat(list) { const out = new Buffer(list.reduce((s, b) => s + b.length, 0)); let o = 0; for (const b of list) { out.set(b, o); o += b.length; } return out; }
  copy(to, at = 0) { to.set(this, at); }
  writeUInt32BE(v, at = 0) { new DataView(this.buffer, this.byteOffset, this.byteLength).setUint32(at, v); }
  toString(how) { if (how !== 'base64') return new TextDecoder().decode(this); let s = ''; for (let i = 0; i < this.length; i += 32768) s += String.fromCharCode(...this.subarray(i, i + 32768)); return btoa(s); }
}
