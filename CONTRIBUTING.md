# contributing

1. Fork the repo.
2. Run `npm install`.
3. Scaffold with `npm run new -- --id=... --name=... --author=... --description=... --category=...`
4. Add the plugin source under `submissions/<id>/`.
5. Run `npm run validate`.
6. Open a PR with a short description of what the plugin does, which provider
   it registers, and which network hosts it talks to.

Keep the diff focused. Do not commit `node_modules`, editor files or generated
zips; CI builds and commits `dist/` and `community-plugins.json` on main.

## review expectations

- the plugin must use `api.Http.fetch` for network access
- no native Tauri APIs, Node built-ins, `eval`, cookies or web storage
- permissions must match what the code actually does; declare only the
  capabilities used, or `["none"]` for default-deny (empty is legacy full
  access)
- custom views must fit a 392 px Android viewport
- no analytics, tracking or hidden background requests

## ai-assisted contributions

no autonomous AI-agent contributions from new contributors. no vibecoded PRs. every change must be understood, tested and owned by the contributor personally; if you can't explain your code, don't send it.

AI-assisted contributions are welcome when you personally review, understand and test the result. disclose the assistance in every commit with an `Assisted-by: <tool or model>` trailer alongside your `Signed-off-by` trailer. do not send unreviewed generated code, and do not open a PR you cannot explain.

## behavior

[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) (technical scope only, no politics, no harassment, stay neutral).
