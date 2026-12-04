import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { CATEGORIES, PLUGIN_ID, ROOT, SUBMISSIONS_DIR } from './lib.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.join('=')];
  }),
);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (key, label, fallback = '') => {
  if (args[key]) return args[key];
  const answer = (await rl.question(`${label}${fallback ? ` [${fallback}]` : ''}: `)).trim();
  return answer || fallback;
};

const id = await ask('id', 'Plugin id (nuclear-plugin-my-plugin)');
if (!PLUGIN_ID.test(id)) {
  console.error('id must match nuclear-plugin-<lowercase-slug>');
  process.exit(1);
}
const name = await ask('name', 'Display name', id.replace(/^nuclear-plugin-/, '').replace(/-/g, ' '));
const author = await ask('author', 'Author', 'your-name');
const description = await ask('description', 'Description', 'A Sonarium plugin.');
const category = await ask('category', `Category (${[...CATEGORIES].join(', ')})`, 'metadata');
if (!CATEGORIES.has(category)) {
  console.error(`unknown category "${category}"`);
  process.exit(1);
}

const target = join(SUBMISSIONS_DIR, id);
if (existsSync(target)) {
  console.error(`${target} already exists`);
  process.exit(1);
}

cpSync(join(ROOT, 'template'), target, { recursive: true });
for (const file of ['package.json', 'index.ts', 'README.md']) {
  const path = join(target, file);
  const content = readFileSync(path, 'utf8')
    .replaceAll('nuclear-plugin-my-plugin', id)
    .replaceAll('My Plugin', name)
    .replaceAll('your-name', author)
    .replaceAll('What this plugin does in one sentence.', description)
    .replaceAll('"metadata"', JSON.stringify(category));
  writeFileSync(path, content);
}

rl.close();
console.log(`\nCreated submissions/${id}`);
console.log('Next: write the plugin, then run `npm run validate`.');
