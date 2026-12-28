import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/viewer/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'eof', logLevel: 'warning' });
for (const f of ['index.html', 'app.css']) cpSync(`src/viewer/${f}`, `dist/${f}`);
// app.js holds these packages, so their licences go with it.
writeFileSync('dist/LICENSES.txt', ['three', '@dimforge/rapier3d-compat', 'fflate'].map((p) => `${p}\n${'='.repeat(p.length)}\n\n${readFileSync(`node_modules/${p}/LICENSE`, 'utf8').trim()}\n`).join('\n\n'));
console.log(`dist/app.js ${(statSync('dist/app.js').size / 1e6).toFixed(1)} MB`);
