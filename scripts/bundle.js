import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
// What little of Node the shared code uses, for a page.
const browser = { alias: { 'node:zlib': './src/web/node.js' }, inject: ['src/web/node.js'] };
await build({ entryPoints: ['src/viewer/app.js'], ...browser, bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'eof', logLevel: 'warning' });
for (const f of ['index.html', 'app.css']) cpSync(`src/viewer/${f}`, `dist/${f}`);
// The hosted viewer: the same page with an app around it, and its backend for a worker. OpenCascade stays out of both.
const web = { ...browser, bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof', logLevel: 'warning' };
await build({ ...web, entryPoints: ['src/web/start.js'], outfile: 'dist/start.js', legalComments: 'none' });
await build({ ...web, entryPoints: ['src/web/widget.js'], outfile: 'dist/widget.js' });
await build({ ...web, entryPoints: ['src/web/worker.js'], outfile: 'dist/worker.js' });
// These files hold these packages, so their licences go with them.
writeFileSync('dist/LICENSES.txt', ['three', '@dimforge/rapier3d-compat', 'fflate', 'zod', 'replicad', 'opentype.js', 'flatbush', '@modelcontextprotocol/ext-apps', '@modelcontextprotocol/client', '@modelcontextprotocol/core'].map((p) => `${p}\n${'='.repeat(p.length)}\n\n${readFileSync(`node_modules/${p}/LICENSE`, 'utf8').trim()}\n`).join('\n\n'));
console.log(['app', 'start', 'widget', 'worker'].map((f) => `dist/${f}.js ${(statSync(`dist/${f}.js`).size / 1e6).toFixed(1)} MB`).join(', '));
