import { fork } from 'node:child_process';
import { createRequire } from 'node:module';
import { realpathSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = realpathSync(path.dirname(fileURLToPath(import.meta.url))), require = createRequire(import.meta.url);
const libraries = [...new Set(['replicad', 'replicad-opencascadejs/package.json'].map((n) => { const p = realpathSync(require.resolve(n)), k = p.lastIndexOf(`node_modules${path.sep}`); return p.slice(0, k + 12); }))];

const start = (dir, how = []) => {
  const flags = ['--no-warnings', '--max-old-space-size=4096', '--permission', ...[here, path.dirname(here), dir, ...libraries].map((p) => `--allow-fs-read=${p}`)];
  return fork(path.join(here, 'runner.js'), how, { execArgv: flags, serialization: 'advanced', env: {}, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], cwd: dir });
};

/** Run one job on a design in its own sandboxed process. */
export function run(dir, job, { timeout = 90000 } = {}) {
  dir = realpathSync(dir);
  if (!existsSync(path.join(dir, 'design.mjs'))) return Promise.reject(new Error(`No design.mjs in ${dir}. Start one with "makeathing new".`));
  return new Promise((resolve, reject) => {
    const child = start(dir);
    let log = '', done = false;
    child.stderr.on('data', (d) => { log = (log + d).slice(-3000); });
    const finish = (fn, v) => { if (!done) { done = true; clearTimeout(timer); child.kill('SIGKILL'); fn(v); } };
    const timer = setTimeout(() => finish(reject, new Error(`Stopped after ${timeout / 1000} s. Look for an endless loop, or simplify the shape.`)), timeout);
    child.on('message', (m) => (m.ok ? finish(resolve, m.result) : finish(reject, new Error(m.error))));
    child.on('error', (e) => finish(reject, e));
    child.on('exit', (code) => setTimeout(() => finish(reject, new Error(`The build process ended early (code ${code}). ${log.split('\n').filter(Boolean).slice(0, 6).join(' ')}`)), 50));
    child.send({ ...job, dir });
  });
}

/** The same sandbox, kept running: the CAD kernel stays loaded and unchanged solids are remembered. One job at a time. */
export class Warm {
  constructor(dir) { this.dir = dir; }
  async run(job, { timeout = 90000 } = {}) {
    const dir = realpathSync(this.dir);
    if (!existsSync(path.join(dir, 'design.mjs'))) return run(dir, job);
    if (this.doubt && !job.quick) this.stop();
    const child = (this.child ??= start(dir, ['warm']));
    try {
      return await new Promise((resolve, reject) => {
        let log = ''; const hear = (d) => { log = (log + d).slice(-3000); };
        const done = (fn, v) => { clearTimeout(timer); child.stderr.off('data', hear); child.off('message', reply); child.off('error', broke); child.off('exit', gone); fn(v); };
        const lost = (text) => { this.stop(child); done(reject, new Error(text)); };
        const timer = setTimeout(() => lost(`Stopped after ${timeout / 1000} s. Look for an endless loop, or simplify the shape.`), timeout);
        const reply = (m) => { if (m.heavy) this.stop(child); if (m.ok) done(resolve, m.result); else done(reject, new Error(m.error)); };
        const broke = (e) => lost(e.message), gone = (code) => lost(`The build process ended early (code ${code}). ${log.split('\n').filter(Boolean).slice(0, 6).join(' ')}`);
        child.stderr.on('data', hear); child.on('message', reply); child.on('error', broke); child.on('exit', gone);
        child.send({ ...job, dir });
      });
    } catch (e) { this.doubt = this.child === child; throw e; } // the next full build then starts from a clean process
  }
  stop(child = this.child) { if (child && child === this.child) { this.child = null; this.doubt = false; } child?.kill('SIGKILL'); }
}
