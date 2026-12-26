import { build } from 'esbuild';
import { cpSync, mkdirSync, statSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/viewer/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'eof', logLevel: 'warning' });
for (const f of ['index.html', 'app.css']) cpSync(`src/viewer/${f}`, `dist/${f}`);
console.log(`dist/app.js ${(statSync('dist/app.js').size / 1e6).toFixed(1)} MB`);
