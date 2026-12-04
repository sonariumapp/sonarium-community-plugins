# My Plugin

Describe what the plugin does, which providers it registers, and any settings.

## permissions

- `network` if it talks to a remote service.

## development

```sh
npm run validate
```

The CI checks the manifest, bundles the TypeScript and scans for native or
unscoped APIs. Do not commit `node_modules` or generated zips.
