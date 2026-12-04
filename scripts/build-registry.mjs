import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  buildPlugin,
  DIST_DIR,
  listSubmissions,
  REGISTRY_FILE,
  registryEntry,
  SUBMISSIONS_DIR,
} from './lib.mjs';

const check = process.argv.includes('--check');
const errors = [];
const plugins = [];

for (const id of listSubmissions()) {
  const result = await buildPlugin(id, join(SUBMISSIONS_DIR, id), DIST_DIR);
  if (result.errors.length) {
    errors.push(...result.errors);
    continue;
  }
  plugins.push(registryEntry(id, result.manifest, result.sha256));
}

if (errors.length) {
  console.error('Cannot build the community registry:\n');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

const previous = existsSync(REGISTRY_FILE)
  ? JSON.parse(readFileSync(REGISTRY_FILE, 'utf8'))
  : { plugins: [] };
const addedAt = new Map(
  (previous.plugins ?? []).map((plugin) => [plugin.id, plugin.addedAt]),
);
const today = new Date().toISOString();
for (const plugin of plugins) {
  plugin.addedAt = addedAt.get(plugin.id) ?? today;
}

const registry = {
  $schema: './schema/community-plugins.schema.json',
  version: 1,
  plugins,
};
const body = JSON.stringify(registry, null, 2) + '\n';

if (check) {
  const current = existsSync(REGISTRY_FILE)
    ? readFileSync(REGISTRY_FILE, 'utf8')
    : '';
  if (current !== body) {
    console.error('community-plugins.json is out of date; run npm run build.');
    process.exit(1);
  }
  console.log(`Registry is up to date (${plugins.length} plugins).`);
  process.exit(0);
}

writeFileSync(REGISTRY_FILE, body);
console.log(`Wrote community-plugins.json with ${plugins.length} plugins.`);
