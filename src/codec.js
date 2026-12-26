// Typed arrays inside JSON, for the live page and the shared file. Browser-safe.
const TYPES = { f: Float32Array, u: Uint32Array };
export const encode = (data) => JSON.stringify(data, (_, v) => (v instanceof Float32Array || v instanceof Uint32Array ? { $: v instanceof Float32Array ? 'f' : 'u', b: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') } : v));
export const decode = (text) => JSON.parse(text, (_, v) => { if (!v || !v.$ || typeof v.b !== 'string') return v; const s = atob(v.b), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TYPES[v.$](b.buffer); });
/** Top of the colour scale: the allowed stress, or the peak when the part is far below that. */
export const scaleTop = (r) => (r.peak < r.allowed / 2 ? r.peak : r.allowed);
/** Dark blue to red, for stress as a share of the most the part should carry. */
export function heat(t) {
  const stops = [[38, 70, 130], [44, 140, 160], [120, 190, 120], [240, 200, 70], [214, 60, 40]], x = Math.max(0, Math.min(0.9999, t)) * 4, i = Math.floor(x), f = x - i;
  return stops[i].map((v, k) => v + (stops[i + 1][k] - v) * f);
}
