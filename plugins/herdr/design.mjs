// Says which design belongs to a folder, for the Herdr app's mod: { folder, mark }, or null.
import { find, mark } from './lib.mjs';

const folder = find(process.argv[2] ?? '.'); console.log(JSON.stringify(folder && { folder, mark: mark(folder) }));
