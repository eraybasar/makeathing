// The bundler does not notice a name nobody defined; it only fails when someone presses the button. Catch it here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const drawn = { 'viewer/joints.js': ['rotate'], 'viewer/land.js': ['dot', 'room'] }; // words inside SVG and shader text, not calls
const root = path.join(import.meta.dirname, '../src'), files = fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.js'));
const shared = new Map(); for (const f of files) for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)) shared.set(m[1], f);
for (const f of files) test(`${f} imports every shared function it calls`, () => {
  const s = fs.readFileSync(path.join(root, f), 'utf8').replace(/^\s*\/\/.*$|\/\*[^]*?\*\//gm, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''").replace(/`[^`]*`/g, (t) => (/\bvec[234]\b/.test(t) ? '``' : t)), missing = [...shared.keys()].filter((n) => !drawn[f]?.includes(n) && new RegExp(`(?<!(?<!\\.\\.)\\.|[\\w$'"\`])${n}\\(`).test(s) && !new RegExp(`^import[^;]*\\b${n}\\b[^;]*from|(?:function\\*?|const|let|class) ${n}\\b|[({,\\s]${n}\\s*[,})=]|^\\s+(?:async |static |get )?${n}\\(.*\\{`, 'm').test(s));
  assert.deepEqual(missing, []);
});
