// The privacy, terms and help pages, from the Markdown in site/pages. On their own, to read before they go live:
//   node scripts/pages.js <out folder>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const NAMES = ['privacy', 'terms', 'support'], DATE = '28 December 2026'; // change it whenever the text changes
const safe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const inline = (t) => safe(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
/** As much Markdown as those pages use: headings, paragraphs, lists and tables. */
export const markdown = (text) => text.trim().split(/\n{2,}/).map((b) => {
  const lines = b.split('\n'), h = b.match(/^(#{1,2}) (.+)$/); if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
  if (lines.every((l) => l.startsWith('- '))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
  if (lines[0].startsWith('|')) { const cells = (l) => l.slice(1, -1).split('|').map((c) => inline(c.trim())), [head, , ...rows] = lines, names = cells(head); return `<table><thead><tr>${names.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c, i) => `<td data-is="${names[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
  return `<p>${inline(lines.join(' '))}</p>`;
}).join('\n');
const style = ':root{color-scheme:light dark;--ink:light-dark(#182023,#e9eeec);--soft:light-dark(#4a565a,#b3bebc);--line:light-dark(#18202322,#e9eeec1f)}*{box-sizing:border-box}body{margin:0;background:light-dark(#e9eceb,#0c0e0f);color:var(--soft);font:17px/1.6 "Avenir Next","Segoe UI","Helvetica Neue",system-ui,sans-serif;-webkit-font-smoothing:antialiased}header,main,footer{max-width:760px;margin:auto;padding:18px 20px}header{display:flex;gap:28px}header a{color:var(--ink);font-weight:600;font-size:18px;text-decoration:none;padding:10px 0}main{padding-bottom:64px}.logo{display:block;width:auto;height:36px;background:none}h1{color:var(--ink);font-size:clamp(34px,5vw,52px);line-height:1.05;letter-spacing:-.02em;font-weight:600;margin:28px 0 20px}h2{color:var(--ink);font-size:24px;line-height:1.2;font-weight:600;margin:44px 0 12px}p,ul{margin:0 0 14px;text-wrap:pretty}ul{padding-left:22px}li{margin-bottom:8px}strong{color:var(--ink);font-weight:600}a{color:light-dark(#2457c5,#8fb0ff);text-underline-offset:3px}table{width:100%;border-collapse:collapse;font-size:16px;margin:6px 0 20px}th,td{text-align:left;vertical-align:top;padding:12px 16px 12px 0;border-top:1px solid var(--line)}th{color:var(--ink);font-weight:600;border:0}footer{display:flex;flex-wrap:wrap;gap:8px 28px;font-size:15px;border-top:1px solid var(--line);padding-bottom:44px}footer a{color:var(--soft)}:focus-visible{outline:2px solid;outline-offset:3px}@media(max-width:620px){thead{display:none}td{display:block;border:0;padding:0 0 8px}td::before{content:attr(data-is);display:block;font-size:14px;color:var(--ink);font-weight:600}tr{display:block;border-top:1px solid var(--line);padding:14px 0 6px}}';
/** { privacy, terms, support }: whole pages. who: { name, address, email } of whoever runs the server. */
export const legal = (who, base = '/') => Object.fromEntries(NAMES.map((n) => {
  const text = fs.readFileSync(new URL(`../site/pages/${n}.md`, import.meta.url), 'utf8').replaceAll('{date}', DATE).replaceAll('{publisher}', who.name).replaceAll('{address}', who.address).replaceAll('{email}', who.email), title = text.match(/^# (.+)$/m)[1];
  return [n, `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title} · Makeathing</title>\n<link rel="canonical" href="${base}${n}/">\n<link rel="icon" href="/media/icon-96.png" sizes="96x96" type="image/png">\n<link rel="icon" href="/media/icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="/media/icon-180.png">\n<style>${style}</style>\n</head>\n<body>\n<header><a href="/"><picture><source srcset="/media/logo-dark.svg" media="(prefers-color-scheme: dark)"><img class="logo" src="/media/logo-light.svg" width="1287" height="203" alt="Makeathing"></picture></a></header>\n<main>\n${markdown(text)}\n</main>\n<footer><a href="/support/">Help</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="https://github.com/eraybasar/makeathing">GitHub</a></footer>\n</body>\n</html>\n`];
}));
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2]; if (!out) { console.error('Usage: node scripts/pages.js <out folder>'); process.exit(1); }
  const who = JSON.parse(fs.readFileSync(new URL('../site/publisher.json', import.meta.url), 'utf8')), shown = Object.fromEntries(['name', 'address', 'email'].map((k) => [k, who[k] || `[${k} still to fill in]`]));
  for (const [n, html] of Object.entries(legal(shown))) { fs.mkdirSync(path.join(out, n), { recursive: true }); fs.writeFileSync(path.join(out, n, 'index.html'), html); } console.log(NAMES.map((n) => path.join(out, n, 'index.html')).join('\n'));
}
