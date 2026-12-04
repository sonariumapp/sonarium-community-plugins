import { join } from 'node:path';

import { buildPlugin, DIST_DIR, listSubmissions, SUBMISSIONS_DIR } from './lib.mjs';

const errors = [];
for (const id of listSubmissions()) {
  const result = await buildPlugin(id, join(SUBMISSIONS_DIR, id), DIST_DIR);
  errors.push(...result.errors);
}

if (errors.length) {
  console.error('Plugin validation failed:\n');
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log(`Validated ${listSubmissions().length} plugin(s).`);
