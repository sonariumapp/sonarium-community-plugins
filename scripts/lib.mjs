import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { build } from 'esbuild';
import { zipSync } from 'fflate';

export const ROOT = process.cwd();
export const SUBMISSIONS_DIR = join(ROOT, 'submissions');
export const DIST_DIR = join(ROOT, 'dist');
export const REGISTRY_FILE = join(ROOT, 'community-plugins.json');
export const RAW_BASE =
  'https://git.cafe/api/repos/sonariumapp/sonarium-community-plugins/raw?ref=main&path=';

export const CATEGORIES = new Set([
  'streaming',
  'metadata',
  'lyrics',
  'scrobbling',
  'dashboard',
  'playlists',
  'discovery',
  'other',
]);
export const PERMISSIONS = new Set(['none', 'network', 'library', 'history', 'favorites', 'playlists', 'downloads', 'storage', 'credentials', 'shell', 'playback', 'queue', 'discord-presence']);
const isPermission = (permission) => PERMISSIONS.has(permission) || /^network:[a-z0-9.*,-]+$/.test(permission);
export const PLUGIN_ID = /^(?:nuclear|sonarium)-plugin-[a-z0-9][a-z0-9-]*$/;
export const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

const FORBIDDEN = [
  [/@tauri-apps/, 'native Tauri APIs'],
  [/from\s+['"]node:/, 'Node built-ins'],
  [/\brequire\s*\(/, 'CommonJS require'],
  [/\beval\s*\(/, 'eval'],
  [/new\s+Function\s*\(/, 'new Function'],
  [/window\.open\s*\(/, 'window.open'],
  [/document\.cookie/, 'document.cookie'],
  [/\blocalStorage\b/, 'localStorage'],
  [/\bsessionStorage\b/, 'sessionStorage'],
  [/\bfetch\s*\(/, 'raw fetch; use api.Http.fetch'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
];

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export const listSubmissions = () => {
  if (!existsSync(SUBMISSIONS_DIR)) {
    return [];
  }
  return readdirSync(SUBMISSIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
};

const authorName = (author) => {
  if (typeof author === 'string') {
    return author;
  }
  if (author && typeof author === 'object' && typeof author.name === 'string') {
    return author.name;
  }
  return '';
};

export const validateManifest = (id, manifest, dir) => {
  const errors = [];
  const fail = (message) => errors.push(`${id}: ${message}`);

  if (!PLUGIN_ID.test(id)) {
    fail('folder id must match nuclear-plugin-<slug>');
  }
  if (manifest.name !== id) {
    fail(`package name must be exactly "${id}"`);
  }
  if (!VERSION.test(manifest.version ?? '')) {
    fail('version must be semver');
  }
  if (!manifest.description || manifest.description.length < 10) {
    fail('description must be at least 10 characters');
  }
  if (!authorName(manifest.author)) {
    fail('author is required');
  }
  if (!['AGPL-3.0-only', 'GPL-3.0-only', 'MIT'].includes(manifest.license)) {
    fail('license must be AGPL-3.0-only, GPL-3.0-only or MIT');
  }
  const nuclear = manifest.nuclear ?? {};
  if (!nuclear.displayName || typeof nuclear.displayName !== 'string') {
    fail('nuclear.displayName is required');
  }
  const categories = nuclear.categories ?? [];
  if (!Array.isArray(categories) || categories.length === 0) {
    fail('nuclear.categories must be a non-empty array');
  }
  for (const category of categories) {
    if (!CATEGORIES.has(category)) {
      fail(`unknown category "${category}"`);
    }
  }
  for (const permission of nuclear.permissions ?? []) {
    if (!isPermission(permission)) {
      fail(`unknown permission "${permission}"`);
    }
  }

  const main = manifest.main ?? 'index.ts';
  if (main.includes('..') || main.startsWith('/')) {
    fail('main must be a relative path inside the plugin folder');
  }
  if (!existsSync(join(dir, main))) {
    fail(`main file "${main}" does not exist`);
  }

  return errors;
};

export const scanSource = (id, entryPath) => {
  const errors = [];
  const source = readFileSync(entryPath, 'utf8');
  for (const [pattern, label] of FORBIDDEN) {
    if (pattern.test(source)) {
      errors.push(`${id}: forbidden ${label}`);
    }
  }
  if (statSync(entryPath).size > 1_000_000) {
    errors.push(`${id}: entry file is larger than 1 MB`);
  }
  return errors;
};

export const buildPlugin = async (id, dir, outDir) => {
  const manifest = readJson(join(dir, 'package.json'));
  const main = manifest.main ?? 'index.ts';
  const errors = [
    ...validateManifest(id, manifest, dir),
    ...scanSource(id, join(dir, main)),
  ];
  if (errors.length) {
    return { errors };
  }

  const outputDir = join(outDir, id, manifest.version);
  const outputFile = join(outputDir, 'index.js');
  try {
    await build({
      entryPoints: [join(dir, main)],
      outfile: outputFile,
      bundle: true,
      format: 'cjs',
      platform: 'browser',
      target: 'es2022',
      logLevel: 'silent',
      external: [
        '@nuclearplayer/*',
        'react',
        'react-dom',
        'react/jsx-runtime',
      ],
    });
  } catch (error) {
    return { errors: [`${id}: ${error.message}`] };
  }

  // Local midnight so fflate's DOS timestamp is identical in every timezone.
  // The old UTC Date was encoded in local time and made the hashes TZ-dependent.
  const zipDate = new Date(2020, 0, 1, 0, 0, 0);
  const files = {
    'package.json': [
      new TextEncoder().encode(
        JSON.stringify({ ...manifest, main: 'index.js' }, null, 2) + '\n',
      ),
      { mtime: zipDate },
    ],
    'index.js': [new Uint8Array(readFileSync(outputFile)), { mtime: zipDate }],
  };
  const assetsDir = join(dir, 'assets');
  if (existsSync(assetsDir)) {
    for (const name of readdirSync(assetsDir)) {
      files[`assets/${name}`] = [
        new Uint8Array(readFileSync(join(assetsDir, name))),
        { mtime: zipDate },
      ];
    }
  }

  const zip = zipSync(files, { level: 9 });
  if (zip.byteLength > 2_000_000) {
    return { errors: [`${id}: packaged zip is larger than 2 MB`] };
  }
  const zipPath = join(outputDir, 'plugin.zip');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(zipPath, zip);

  return {
    errors: [],
    manifest,
    zipPath,
    sha256: createHash('sha256').update(zip).digest('hex'),
  };
};

export const registryEntry = (id, manifest, sha256) => ({
  id,
  name: manifest.nuclear.displayName,
  icon: manifest.nuclear.icon,
  description: manifest.description,
  author: authorName(manifest.author),
  repo: 'sonariumapp/sonarium-community-plugins',
  category: manifest.nuclear.categories[0],
  categories: manifest.nuclear.categories,
  tags: manifest.nuclear.tags ?? [],
  version: manifest.version,
  downloadUrl: `${RAW_BASE}dist/${id}/${manifest.version}/plugin.zip`,
  sha256,
  platforms: manifest.nuclear.platforms ?? ['desktop', 'android'],
});
