import { readFileSync } from 'node:fs';
export const guide = () => readFileSync(new URL('../skill/SKILL.md', import.meta.url), 'utf8').replace(/^---[\s\S]*?---\n/, '');
