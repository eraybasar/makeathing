import { build } from 'esbuild';
import path from 'node:path';
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
// What little of Node the shared code uses, for a page.
const browser = { alias: { 'node:zlib': './src/web/node.js' }, inject: ['src/web/node.js'] };
await build({ entryPoints: ['src/viewer/app.js'], ...browser, bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'eof', logLevel: 'warning' });
for (const f of ['index.html', 'app.css']) cpSync(`src/viewer/${f}`, `dist/${f}`);
// Makeathing Studio's page: the Pi plugin's own screens, with src/studio in the place of Pi and of what only Pi has.
const own = path.resolve('src/studio'), instead = { name: 'without Pi', setup(b) { b.onResolve({ filter: /^@earendil-works\// }, () => ({ path: `${own}/pi.tsx` })); b.onResolve({ filter: /^\.\/(new|project-screen)\.tsx$/ }, (a) => (a.importer.endsWith('/shop-app.tsx') ? { path: `${own}/${a.path.includes('new') ? 'new' : 'project'}.tsx` } : null)); } };
await build({ entryPoints: { studio: 'src/studio/page.tsx' }, plugins: [instead], alias: { react: './node_modules/react' }, tsconfigRaw: {}, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, bundle: true, minify: true, format: 'esm', target: 'es2022', outdir: 'dist', legalComments: 'eof', logLevel: 'warning' });
cpSync('src/studio/index.html', 'dist/studio.html');
// The hosted viewer: the same page with an app around it, and its backend for a worker. OpenCascade stays out of both.
const web = { ...browser, bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof', logLevel: 'warning' };
await build({ ...web, entryPoints: ['src/web/start.js'], outfile: 'dist/start.js', legalComments: 'none' });
await build({ ...web, entryPoints: ['src/web/widget.js'], outfile: 'dist/widget.js' });
await build({ ...web, entryPoints: ['src/web/worker.js'], outfile: 'dist/worker.js' });
// These files hold these packages, so their licences go with them.
writeFileSync('dist/LICENSES.txt', ['three', '@dimforge/rapier3d-compat', 'fflate', 'zod', 'replicad', 'opentype.js', 'flatbush', 'react', 'react-dom', 'scheduler', '@modelcontextprotocol/ext-apps', '@modelcontextprotocol/client', '@modelcontextprotocol/core'].map((p) => `${p}\n${'='.repeat(p.length)}\n\n${readFileSync(`node_modules/${p}/LICENSE`, 'utf8').trim()}\n`).join('\n\n'));
console.log(['app', 'studio', 'start', 'widget', 'worker'].map((f) => `dist/${f}.js ${(statSync(`dist/${f}.js`).size / 1e6).toFixed(1)} MB`).join(', '));
