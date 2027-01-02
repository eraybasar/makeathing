// Puts the mod in the Herdr app, or with --remove takes it out. The app sees it within a second. Nothing else in its folder is touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = process.env.HERDR_APP_HOME ?? path.join(os.homedir(), '.config/herdr-app'), mods = path.join(home, 'mods'), at = path.join(mods, 'makeathing'), from = path.join(import.meta.dirname, 'makeathing');
const ours = () => { try { return fs.readFileSync(path.join(at, 'main.js'), 'utf8').startsWith('// Makeathing in the Herdr app'); } catch { return false; } };
if (!fs.existsSync(mods)) { console.error('The Herdr app was not found. Open it once first.'); process.exit(1); }
if (fs.existsSync(at) && !ours()) { console.error(`There is another mod named makeathing in ${mods}. It was left alone.`); process.exit(1); }
if (process.argv.includes('--remove')) { fs.rmSync(at, { recursive: true, force: true }); console.log('Makeathing is out of the Herdr app. Your projects are still there.'); process.exit(); }
// File by file, mod.json last: the app may look at any moment.
fs.mkdirSync(at, { recursive: true });
fs.writeFileSync(path.join(at, 'where.js'), `// The folder of the programs this mod starts. install.mjs fills it in.\nexport const programs = ${JSON.stringify(path.join(import.meta.dirname, '../herdr'))};\n`);
for (const f of ['cube.svg', 'main.js', 'mod.json']) fs.copyFileSync(path.join(from, f), path.join(at, f));
console.log('Makeathing is in the Herdr app. Press Cmd+Shift+P and type Makeathing.');
