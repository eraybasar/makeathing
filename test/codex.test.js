// The Codex install: the files Codex reads, in the one layout it loads with a longer start.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
test('the marketplace leads to a whole plugin of this version', () => {
  const [entry] = json('.agents/plugins/marketplace.json').plugins, at = entry.source.path; assert.ok(at.startsWith('./'));
  const p = json(path.join(at, '.codex-plugin/plugin.json')), has = (f) => fs.existsSync(path.join(root, at, f)); assert.equal(p.name, entry.name);
  assert.equal(p.version, json('package.json').version, 'Codex only fetches a plugin again when its version changes'); assert.ok(!has('plugin.json') && !has('mcp.json'), 'a plugin.json at the top wins, and then the server is not loaded');
  for (const f of [p.skills, p.mcpServers, p.interface.logo, p.interface.composerIcon, 'skills/makeathing/SKILL.md']) assert.ok(has(f), f);
  const s = json(path.join(at, p.mcpServers)).mcpServers.makeathing; assert.deepEqual([s.command, ...s.args], ['npx', '-y', 'makeathing@latest', 'mcp']); assert.ok(s.startup_timeout_sec >= 60, 'the first start downloads it');
});
