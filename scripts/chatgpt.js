// Packs plugins/chatgpt for OpenAI's directory, after checking it against their published limits: npm run chatgpt
// --draft packs it with things still missing, to look at. It says what is missing.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';
const at = new URL('../plugins/chatgpt/', import.meta.url), json = (f) => JSON.parse(fs.readFileSync(new URL(f, at), 'utf8'));
/** What OpenAI would send back, and what only we can still fill in. From developers.openai.com/plugins/deploy/submission, read 28 December 2026. */
export function faults(p = json('plugin.json'), m = json('mcp.json')) {
  const wrong = [], missing = [], o = p.extensions['com.openai'], i = o.interface, { positive, negative } = o.review.test_cases, need = (ok, what) => { if (!ok) wrong.push(what); };
  for (const [k, most] of Object.entries({ displayName: 30, shortDescription: 30, longDescription: 4000, developerName: 80 })) need(i[k] && i[k].length <= most, `${k} must be 1 to ${most} characters`);
  need(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.name) && p.name.length <= 64, 'name'); need(/^\d+\.\d+\.\d+$/.test(p.version), 'version'); need(p.description.length <= 1024, 'description is over 1024 characters'); need((p.keywords ?? []).length <= 25, 'more than 25 keywords');
  for (const k of ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL']) need(/^https:\/\//.test(i[k]) && i[k].length <= 1024, `${k} must be an https address`);
  need(i.defaultPrompt.length <= 3 && new Set(i.defaultPrompt).size === i.defaultPrompt.length && i.defaultPrompt.every((t) => t.length <= 128 && !/[\n@]/.test(t)), 'defaultPrompt'); need(i.capabilities.length <= 20 && i.capabilities.every((t) => t && t.length <= 120), 'capabilities');
  need(positive.length === 5 && positive.every((c) => c.description && c.prompt && c.tools_triggered && c.expected_behavior), 'five complete positive tests are needed'); need(negative.length === 3 && negative.every((c) => c.description && c.prompt), 'three complete negative tests are needed'); need(o.publication.release_notes, 'release_notes');
  for (const k of ['composerIcon', 'logo']) { const svg = i[k].startsWith('./') && fs.readFileSync(new URL(i[k], at), 'utf8'), [, w, h] = (svg || '').match(/width="(\d+)" height="(\d+)"/) ?? []; need(w === h && +w >= 48, `${k} must be square and at least 48 wide`); }
  const servers = Object.values(m.mcpServers); need(servers.length === 1 && /^https:\/\//.test(servers[0].url) && servers[0].extensions['com.openai'].auth.type === 'none' && !servers[0].headers, 'one https server with no sign-in');
  if (!o.review.demo_recording_url) missing.push('demo_recording_url: the address of a walkthrough film'); return { wrong, missing };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { wrong, missing } = faults(), stop = [...wrong, ...(process.argv.includes('--draft') ? [] : missing)]; for (const t of wrong) console.error(`Wrong: ${t}`); for (const t of missing) console.error(`Missing: ${t}`); if (stop.length) process.exit(1);
  const root = at.pathname, files = fs.readdirSync(root, { recursive: true }).filter((f) => !path.basename(f).startsWith('.') && f !== 'SUBMIT.md' && fs.statSync(path.join(root, f)).isFile()); fs.mkdirSync('cloud', { recursive: true });
  fs.writeFileSync('cloud/makeathing-chatgpt.zip', zipSync(Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(root, f))])))); console.log(`cloud/makeathing-chatgpt.zip: ${files.join(', ')}`);
}
