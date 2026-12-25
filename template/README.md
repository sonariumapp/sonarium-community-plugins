# My Plugin

Describe what the plugin does, which providers it registers, and any settings.

## permissions

The template starts with `["none"]` (default-deny). Declare only what the
plugin uses: `network` or a scoped `network:host.example,*.host.example` for
`api.Http.fetch`, plus any domain grants it needs (`library`, `history`,
`favorites`, `playlists`, `downloads`, `storage`, `credentials`, `shell`,
`playback`, `queue`, `discord-presence`).

## development

```sh
npm run validate
```

The CI checks the manifest, bundles the TypeScript and scans for native or
unscoped APIs. Do not commit `node_modules` or generated zips.
