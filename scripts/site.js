// Puts the website together: node scripts/site.js <out folder> <address it will have> <design folder>
import fs from 'node:fs';
import path from 'node:path';
import { Project } from '../src/project.js';
import { share } from '../src/server.js';
import { legal } from './pages.js';
const [, , out, address, design] = process.argv;
if (!design) { console.error('Usage: node scripts/site.js <out folder> <address> <design folder>'); process.exit(1); }
const who = JSON.parse(fs.readFileSync('site/publisher.json', 'utf8')), missing = ['name', 'address', 'email'].filter((k) => !who[k]);
if (missing.length) { console.error(`The privacy, terms and help pages say who runs Makeathing. Fill in ${missing.join(', ')} in site/publisher.json first.`); process.exit(1); }
if (fs.existsSync(out) && fs.readdirSync(out).length) { console.error(`${out} is not empty.`); process.exit(1); }
const base = address.replace(/\/*$/, '/'), pages = ['index.html', 'play/index.html', 'pi/index.html'], used = new Set();
for (const d of ['play', 'pi']) fs.mkdirSync(path.join(out, d), { recursive: true }); fs.mkdirSync(path.join(out, 'media'));
for (const f of pages) {
  // Link previews need the picture's whole address.
  const html = fs.readFileSync(path.join('site', f), 'utf8').replaceAll('{base}', base).replace(/(property="og:image" content=")(?:\.\.\/)?/g, `$1${base}`).replace('<meta property="og:image"', `<link rel="canonical" href="${base}${f.replace('index.html', '')}">\n<meta property="og:url" content="${base}${f.replace('index.html', '')}">\n<meta property="og:image"`);
  for (const [, m] of html.matchAll(/media\/([\w.-]+\.\w+)/g)) used.add(m);
  fs.writeFileSync(path.join(out, f), html);
}
for (const id of ['design', 'try', 'make']) for (const e of ['mp4', 'jpg']) used.add(`patch-${id}.${e}`); // the page's script names these
for (const m of used) fs.copyFileSync(path.join('site/media', m), path.join(out, 'media', m));
for (const [name, html] of Object.entries(legal(who, base))) { fs.mkdirSync(path.join(out, name)); fs.writeFileSync(path.join(out, name, 'index.html'), html); }
// For agents: plain text and Markdown of the same things.
const text = (f) => fs.readFileSync(f, 'utf8').replaceAll('{base}', base), write = (f, t) => fs.writeFileSync(path.join(out, f), t), skill = text('skill/SKILL.md');
write('llms.txt', text('site/llms.txt')); write('index.md', text('site/index.md')); write('pi/index.md', text('site/pi/index.md')); write('SKILL.md', skill); write('404.html', text('site/404.html'));
write('llms-full.txt', [text('site/llms.txt'), text('site/index.md'), text('site/pi/index.md'), skill.replace(/^---[\s\S]*?---\n/, '')].join('\n\n---\n\n'));
write('robots.txt', `# People, search engines and AI agents are all welcome. Agents: start at ${base}llms.txt\nUser-agent: *\nAllow: /\n\nSitemap: ${base}sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'play/', 'pi/', 'privacy/', 'terms/', 'support/'].map((p) => `<url><loc>${base}${p}</loc></url>`).join('')}</urlset>\n`);
if (!/\.github\.io$/.test(new URL(base).host)) write('CNAME', new URL(base).host);
write('.nojekyll', '');
const page = await share(new Project(path.resolve(design)));
for (const private_ of [process.env.HOME, process.env.USER].filter(Boolean)) if (page.includes(private_)) { console.error(`The design page holds "${private_}". Not finished.`); process.exit(1); }
fs.writeFileSync(path.join(out, 'play', 'glow-bear.html'), page);
console.log(`${out}: ${used.size} pictures and films, design page ${(page.length / 1e6).toFixed(1)} MB`);
process.exit(0);
