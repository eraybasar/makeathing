// Puts the Cloudflare version together in cloud/: node scripts/cloud.js, after npm run build. wrangler.jsonc says where it goes.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { DIRS, file, named } from '../src/host.js';
import { TYPES, PIECE } from '../src/hosted.js';
import { guide } from '../src/guide.js';
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')), out = 'cloud', files = {}, MOST = 25 * 2 ** 20; // Cloudflare's limit for one file
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(`${out}/files/assets`, { recursive: true });
const rules = [];
for (const [name, type] of Object.entries(TYPES)) {
  const { gz, size } = file(name), pieces = Math.ceil(gz.length / PIECE); if (size > MOST) throw new Error(`${name} is ${(size / 2 ** 20).toFixed(1)} MiB, and Cloudflare takes 25.`);
  files[name] = { pieces, size }; fs.copyFileSync(path.join(DIRS(name), name), `${out}/files/assets/${name}`); fs.mkdirSync(`${out}/files/pieces/${name}`, { recursive: true });
  for (let n = 0; n < pieces; n++) fs.writeFileSync(`${out}/files/pieces/${name}/${n}.txt`, gz.subarray(n * PIECE, (n + 1) * PIECE).toString('base64'));
  // The viewer always asks for a file by its version, so a copy can be kept for good.
  rules.push(`/assets/${name}\n  ! Cache-Control\n  ! Content-Type\n  Content-Type: ${type}\n  Cache-Control: public, max-age=31536000, immutable\n  Access-Control-Allow-Origin: *\n  Access-Control-Expose-Headers: x-size\n  Cross-Origin-Resource-Policy: cross-origin\n  X-Content-Type-Options: nosniff\n  X-Size: ${size}`);
}
fs.writeFileSync(`${out}/files/_headers`, rules.join('\n\n') + '\n');
for (const [from, to] of [['dist/LICENSES.txt', 'LICENSES.txt'], ['THIRD_PARTY.md', 'THIRD_PARTY.md']]) fs.copyFileSync(from, `${out}/files/${to}`);
const built = { version, name: named(version), start: fs.readFileSync('dist/start.js', 'utf8'), guide: guide(), files };
await build({ entryPoints: ['src/cloud/worker.js'], outfile: `${out}/server/worker.js`, bundle: true, minify: true, format: 'esm', target: 'es2022', conditions: ['workerd', 'worker', 'browser'], external: ['cloudflare:*', 'node:*'], legalComments: 'eof', logLevel: 'warning', alias: { 'node:zlib': './src/web/node.js' },
  plugins: [{ name: 'built', setup(b) { b.onResolve({ filter: /^built$/ }, () => ({ path: 'built', namespace: 'built' })); b.onLoad({ filter: /.*/, namespace: 'built' }, () => ({ contents: Object.entries(built).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n') })); } }] });
console.log(`${out}/server/worker.js ${(fs.statSync(`${out}/server/worker.js`).size / 1e6).toFixed(1)} MB, viewer ${built.name}`);
