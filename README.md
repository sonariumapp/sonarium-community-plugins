# sonarium-community-plugins

Community plugins for [Sonarium](https://git.cafe/sonariumapp/sonarium), built
and checked here so they can be listed in the app's plugin store.

This repo is a **source + validation** repo, not a free-for-all registry. A
plugin only reaches `community-plugins.json` after it passes the checks below.

## create a plugin

```sh
npm install
npm run new -- --id=nuclear-plugin-my-plugin --name="My Plugin" \
  --author=your-name --description="What it does." --category=metadata
```

That copies `template/` into `submissions/<id>/`. Write the plugin in
`submissions/<id>/index.ts`, then:

```sh
npm run validate
```

The CI validates the manifest, bundles the TypeScript with esbuild, scans for
native/browser APIs that plugins must not use, caps the package size and writes
the zip + sha256 into `dist/`.

## what is accepted

- **mobile first**: the plugin must work in the Android app, not only on the
  desktop player.
- **declared permissions**: Sonarium enforces `nuclear.permissions` from the
  1.0.5 tree. Supported values are `network`/`network:*`,
  `network:host1,*.example.com`, and the domain grants `library`, `history`,
  `favorites`, `playlists`, `downloads`, `storage`, `credentials`, `shell`,
  `playback`, `queue`, `discord-presence`. Declare only what the plugin uses,
  or `["none"]` for default-deny; an empty list is legacy full access for
  existing plugins. Use `api.Http.fetch`, never raw `fetch`, `XMLHttpRequest`
  or `WebSocket`.
- **no native access**: no `@tauri-apps/*`, Node built-ins, `eval`,
  `new Function`, `window.open`, cookies or web storage.
- **license**: AGPL-3.0-only, GPL-3.0-only or MIT.
- **size**: entry file under 1 MB, packaged zip under 2 MB.
- **no bundled SDK**: `@nuclearplayer/plugin-sdk`, React and React DOM are
  external and provided by the host.

The maintainer still reviews the code and the permissions. Passing CI is not
automatic acceptance.

## structure

```
submissions/<id>/package.json   manifest + nuclear metadata
submissions/<id>/index.ts       entry point
submissions/<id>/assets/        optional static assets
scripts/new-plugin.mjs          scaffold from template/
scripts/validate.mjs            manifest, policy, esbuild, zip, sha256
scripts/build-registry.mjs      regenerate community-plugins.json
dist/<id>/<version>/plugin.zip  packaged plugin
```

`community-plugins.json` is generated. Do not edit it by hand.

## how Sonarium gets these plugins

`sonarium-plugins` merges this registry into the app's marketplace. The app
then filters by `platforms` and shows the plugin like any other store entry.

## checks run in CI

- folder/package id match and semver
- categories and permissions allowlist
- license and author
- forbidden API scan
- esbuild bundle
- entry/zip size limits
- SHA-256 of the exact zip

## routes

Accepted plugins stay in this repo and are merged into
`sonariumapp/sonarium-plugins`, which is the registry the app reads. Accepted
themes go through `sonariumapp/sonarium-community-themes` and are imported into
`sonariumapp/sonarium-themes`.

## security

Plugins run inside the Sonarium host with the capabilities the host exposes.
Treat submissions as untrusted until reviewed. Do not add obfuscated code,
remote script loading or credential handling.
