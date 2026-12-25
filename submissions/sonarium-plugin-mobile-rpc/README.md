# Sonarium Mobile RPC

Android-only Sonarium plugin that shares what you are listening to on Discord
and, optionally, as a Fluxer or Stoat custom status.

## providers

- **Discord Rich Presence** — sends the current track, artists, album,
  artwork, playback state and optional history stats to the host's
  `api.DiscordPresence` capability. Requires a Sonarium Android build with
  host Discord RPC support; on older builds the plugin loads safely and shows
  an unsupported status.
- **Fluxer custom status** — optional, off by default. Updates
  `custom_status.text` through `api.Http.fetch`, validates `flx_` user session
  tokens, restores the previous status on stop/disable, and never logs tokens.
- **Stoat custom status** — optional, off by default. Updates the account
  status text, restores the previous text (or clears `StatusText`), throttles
  PATCH requests and never logs tokens.

The plugin also supports up to two Discord presence link buttons and an
optional compact listening summary from `api.History.getSummary('all', 1)`.

## permissions

- `discord-presence` — publish and clear Discord Rich Presence via the host.
- `playback` — read playback state and subscribe to changes.
- `queue` — read the current queue item and subscribe to changes.
- `history` — read listening stats for the presence summary.
- `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`
  — Fluxer and Stoat requests through `api.Http.fetch` only.

## privacy

Fluxer and Stoat user session tokens are entered by the user in plugin
settings and stored as plaintext settings; they are never logged or sent
anywhere except the provider's own API. Tokens have full account access and
are optional; both providers are off by default.

## platforms

Android only. Desktop Sonarium ships its own Discord integration and is not
supported by this plugin.

## development

```sh
npm run validate
npm run check
```
