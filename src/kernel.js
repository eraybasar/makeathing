// Loads the CAD kernel in Node, and lets a design read the files in its own folder.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { toolbox } from './toolbox.js';

export async function loadKernel(dir) {
  const require = createRequire(import.meta.url);
  const [{ default: init }, R] = await Promise.all([import('replicad-opencascadejs'), import('replicad')]);
  const oc = await init({ wasmBinary: readFileSync(require.resolve('replicad-opencascadejs/wasm')), print: () => {}, printErr: () => {} });
  R.setOC(oc);
  return toolbox(R, (file) => {
    const full = path.resolve(dir, file);
    if (!full.startsWith(dir + path.sep)) throw new Error(`"${file}" is outside the project folder.`);
    if (!existsSync(full)) throw new Error(`"${file}" is not in the project folder.`);
    return new Blob([readFileSync(full)]);
  });
}
