<div align="center">
  <img src="https://raw.githubusercontent.com/sonariumapp/sonarium/master/assets/sonarium-logo-256.png" width="128" alt="Sonarium logo" />
  <h1>sonarium mobile rpc</h1>
  <p>discord rich presence and fluxer/stoat custom status for sonarium on android.</p>
</div>

[compatibility](./COMPATIBILITY.md) · [host contract](./HOST_CONTRACT.md) · [local bridge](./integrations/LOCAL_BRIDGE.md) · [orp notes](./docs/OPEN_RICH_PRESENCE.md) · [license](./LICENSE)

## what it is

sonarium mobile rpc is an android-only sonarium plugin (repo `sonarium-mobile-rpc`, package `sonarium-plugin-mobile-rpc`) that shows what you are listening to in Discord and, optionally, as a Fluxer or Stoat custom status. it is not for desktop; sonarium's existing desktop Discord integration is separate and not part of this plugin.

the plugin watches playback and the queue, maps the current track to a small snapshot, and sends it to independent providers:

```text
sonarium playback/queue (+ history summary when enabled)
  -> plugin worker (sonarium mobile rpc)
  -> Discord: api.DiscordPresence.setNowPlaying({...}) -> host native Social SDK
  -> Fluxer:  PATCH /v1/users/@me/settings { custom_status: { text } }
  -> Stoat:   PATCH /users/@me { status: { text } }
```

## features

- **discord rich presence:** the host owns the native android Discord session through `api.DiscordPresence` and the Discord Social SDK unauthenticated flow (no `Connect()`, no OAuth, no user token). the native android bridge ships in sonarium 1.0.9 and newer.
- **official discord and phoenix:** official Discord (`com.discord`) and official Phoenix switched inside the official client (Nitro early access, same package) use the same host Social SDK path.
- **fluxer custom status:** opt-in, off by default. account-wide `custom_status.text` only (not rich presence), with discovery, token validation, exact previous-status restore and safe errors.
- **stoat custom status:** opt-in, off by default. account-wide status text only (not rich presence), with previous-text restore or `StatusText` clear, throttling and safe errors.
- **history stats and buttons:** optional compact listening summary from `api.History.getSummary('all', 1)`, plus up to two link buttons for Discord.
- **no orp claim:** no active public Open Rich Presence standard exists; only a pure legacy-shape helper is included for a future bridge.

## compatibility

| client or service | support |
| --- | --- |
| official Discord for Android (`com.discord`) | **supported** rich presence via host `api.DiscordPresence` and native Social SDK/Binder bridge (sonarium 1.0.9+) |
| official Phoenix switched inside the official client (same `com.discord` package) | **supported** via the same host `api.DiscordPresence` path |
| side-by-side Phoenix (`com.discord.phoenix`, DiscordPhoenixPatcher / Sunbird) | **not supported**; the official Social SDK only binds `com.discord`. host-side future Binder work for `com.discord.socialsdk.rpc.IDiscordRpcService` across package candidates is needed. docs: [integrations/phoenix/README.md](./integrations/phoenix/README.md) |
| Fluxer | **supported custom status** (not rich presence) via the Fluxer provider, off by default |
| Stoat (formerly Revolt) | **supported custom status** (not rich presence) via the Stoat provider, off by default |
| Aliucord / Aliucord Manager | not supported; manager is installer/patcher only with no presence API |
| Raincord | not supported by this plugin; built-in upstream plugin scaffold only |
| Valenced | not supported by this plugin; separate external plugin scaffold only |
| Unbound | not supported by this plugin; separate addon scaffold only |
| Open Rich Presence Protocol (ORP) | no active public standard; pure legacy-shape helper only, see [docs/OPEN_RICH_PRESENCE.md](./docs/OPEN_RICH_PRESENCE.md) |

side-by-side Phoenix notes: Phoenix has no Flux/`LOCAL_ACTIVITY_UPDATE` plugin surface, so there is nothing to hook from this plugin. DiscordPhoenixPatcher's `RpcCacheProvider` PR #25 seeds `FastCacheStore`/`CacheStore`, open issue #72 covers logout after restart, and its browser-source loading is unrelated. Sunbird is a desktop-only mod (EUPL-1.2, desktop `gateway.onSend`/activity, no mobile presence API, issue #622 open for RPC cache); PhoeCord Android is unreleased. see [integrations/phoenix/README.md](./integrations/phoenix/README.md).

modded Discord clients cannot be reached from a sonarium worker plugin: they run in another package or replace Discord's client bundle and inject presence through internal `LOCAL_ACTIVITY_UPDATE`/Flux. the optional companion scaffolds under [`integrations/`](./integrations/) use a separate opt-in loopback bridge (`GET http://127.0.0.1:38471/api/v1/presence`, proposed in [`integrations/LOCAL_BRIDGE.md`](./integrations/LOCAL_BRIDGE.md)); they are not bundled into `plugin.zip`, not loaded or enabled by this plugin, and not published or verified. see [COMPATIBILITY.md](./COMPATIBILITY.md) for the full matrix, licensing discrepancies and ToS caveats.

## requirements

- **android only.** sonarium android build with `api.DiscordPresence` and `discord-presence` for the Discord path; the plugin also declares `playback`, `queue` and `history`.
- **discord path:** Discord for Android (`com.discord`, including official Phoenix switched in the official client) installed and signed in, plus sonarium android 1.0.9+ with the native Discord Social SDK bridge.
- **fluxer and stoat paths:** host `api.Http.fetch` with scoped permission `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`. these providers work independently of the Discord host capability.
- **tokens:** only user-entered Fluxer/Stoat session tokens are used; they are powerful and stored in plugin settings as plaintext (see privacy).
- **application id:** the host reads `integrations.discord.applicationId` (default `1038970224050962582`, configurable in sonarium **Preferences → Integrations**) and exposes it via `getStatus().applicationId`; the plugin only displays it and cannot override it.

### supported sonarium versions

| sonarium android build | discord rich presence |
| --- | --- |
| 1.0.9 and newer | supported: host exposes `api.DiscordPresence` with the native Discord bridge |
| 1.0.7 / 1.0.8 and older | loads safely and shows `Unavailable — host build does not include Discord RPC support.` |
| build without the native bridge | shows the unsupported status with the host reason |

### ponydroid os r / kyocera gratina kyf42

PonyDroidOS R is a crDroid/Android 11 custom ROM for the Kyocera GRATINA KYF42 (1GB RAM flip phone, keypad only, no touchscreen). On that setup:

- **official Discord rich presence:** the host Binder path to `com.discord` works when Discord is installed and signed in, because the local Binder handshake does not require Google Play services. The plugin shows `Unavailable — Discord app is not installed.` / `Unavailable — Discord app is not signed in.` / `Connecting — waiting for Discord.` until the host reports ready.
- **Fluxer / Stoat custom status:** works through the host `api.Http.fetch` capability and is independent of the Discord Binder path.
- **device caveats:** 1GB low RAM and a keypad-only, no-touchscreen UI mean the Discord client may be killed in the background and Sonarium interaction is limited to hardware keys. This repository has not been tested on that hardware; compatibility follows the host contract.

on an unsupported host build the plugin still registers settings and shows diagnostics; Fluxer/Stoat custom status can still work if `api.Http.fetch` is available and their toggles are enabled.

## setup

1. install and enable **Sonarium Mobile RPC** from the sonarium plugin store (once the host capability and registry entry exist) or load this folder with the android dev plugin flow.
2. open sonarium settings under **plugins** and configure the fields listed in [settings](#settings).
3. for Discord rich presence, turn **share listening activity on Discord** on and play. status moves between `Ready — waiting for playback.`, `Active — sharing playback on Discord.` and `Paused — showing a fixed elapsed/remaining time.`.
4. for Fluxer or Stoat, paste your user session token, turn that provider on and play. the provider snapshots the current account status once per session, sets `🎧 {title} — {artist}` while playing or `⏸ {title} — {artist}` while paused (Unicode-safe, max 128 chars), and restores the previous status on playback stop, provider disable, or plugin disable/unload.
5. change the Discord application id in sonarium **Preferences → Integrations** (`integrations.discord.applicationId`). the plugin does not create or override it.

## settings

- **share listening activity on Discord:** toggle, off by default.
- **Discord Rich Presence status / endpoint:** read-only diagnostics; endpoint shows host transport, application id, installed/signed-in/connection state, host `reason` while available and informational `owned by <pluginId>` when another plugin currently owns presence.
- **share listening stats:** toggle, on by default; adds a compact history summary when available, errors ignored silently.
- **presence button label / url:** first link button, defaults `Get Sonarium` / `https://sonariumapp.github.io/`; empty URL hides it.
- **second presence button label / url:** optional second button, empty URL hides it.
- **share custom status on Fluxer:** toggle, off by default (custom status only, not rich presence).
- **Fluxer session token:** password field, placeholder `flx_…`; user session token starting with `flx_`. OAuth/bot tokens are rejected by the API for settings.
- **Fluxer custom status:** read-only state and safe error; never shows the token.
- **share custom status on Stoat:** toggle, off by default (custom status only, not rich presence).
- **Stoat session token:** password field; user session token.
- **Stoat custom status:** read-only state and safe error; never shows the token.

## status values

| status | meaning |
| --- | --- |
| `Unavailable — host build does not include Discord RPC support.` | `api.DiscordPresence` is missing, or `getStatus()` returned `available: false` / threw. |
| `Unavailable — Discord app is not installed.` | host reports `available: true` with `installed: false`; host `reason` is appended when present. |
| `Unavailable — Discord app is not signed in.` | host reports `available: true` with `signedIn: false`; host `reason` is appended when present. |
| `Connecting — waiting for Discord.` | host reports `available: true` with `connected: false`; host `reason` is appended when present. |
| `Unavailable — Discord Rich Presence is disabled in host.` | host reports `enabled: false`. |
| `Off — enable above to share listening activity on Discord.` | host supports it, toggle is off. |
| `Ready — waiting for playback.` | enabled, nothing is currently being shared. |
| `Active — sharing playback on Discord.` | a playing snapshot was accepted by the host. |
| `Paused — showing a fixed elapsed/remaining time.` | a paused snapshot was accepted; the host renders a fixed elapsed/remaining readout in the Discord state line. |
| `Error — <message>` | the host rejected a call; shown until the next success. legacy `discord-presence-owned` rejections are informational and never shown as errors. |
| `Off — plugin is disabled.` | the plugin was disabled or unloaded. |

the endpoint field shows what the host reports, including `installed` state, sign-in/connection state, the host `reason` while available and informational `owned by <pluginId>` when another plugin currently owns presence. ownership is last-writer-wins; the plugin publishes normally on the next sync rather than showing an ownership error.

Fluxer/Stoat status fields show safe states like `Checking Fluxer session…`, `Ready — waiting for playback.`, `Active — sharing custom status on Fluxer.`, `Off — …`, `Error — Fluxer rejected the session token (HTTP 401).` and `Error — Stoat request failed (HTTP 429).`. they never include tokens or response bodies.

## behaviour

### discord rich presence

- sends `api.DiscordPresence.setNowPlaying(snapshot)` on play, pause/resume, seek, track change, duration/artwork/button/stats changes and when **share listening stats** changes.
- snapshot fields: title, artist, optional album, `isPlaying`, `positionSeconds`, `durationSeconds`, `startedAt` while playing; `artworkUrl` only from a valid public http(s) track artwork URL; up to two `buttons` (labels ≤32 chars, http(s) URLs ≤512 chars, invalid URLs filtered, empty URL hides a button); optional `listeningStats.summary` from `api.History.getSummary('all', 1)` (first line after the colon, ≤64 chars). `trackUrl` is supported by the host contract but not configured/sent here.
- paused: `isPlaying: false`, `positionSeconds`, `durationSeconds`, no `startedAt`; the host renders the fixed readout.
- stopped or no current item: `api.DiscordPresence.clear()`.
- history errors, missing History or empty summaries are ignored silently; presence and status are unaffected.
- natural playback ticks are coalesced/deduplicated in the plugin; the host owns rate limiting. failed sets retry on the next real state change and on a 15-second retry timer while sharing stays enabled, with the same minimum backoff; the timer is cleared on successful send, disable and unload. legacy ownership errors are informational and also retried.
- ownership is last-writer-wins: any authorized plugin can publish and becomes `ownerPluginId`; `clear()` only clears when the caller is the current owner and is otherwise a no-op.

### fluxer custom status

- discovery: `GET https://fluxer.com/.well-known/fluxer` → `endpoints.api_public`, falling back to `https://fluxer.com/api` when discovery fails or is incomplete.
- token: user session token starting with `flx_`, sent as `Authorization: <token>` (raw). invalid/401/403 responses show a safe error and are not retried in a loop.
- snapshot/validate: `GET {api}/v1/users/@me/settings`; stores the exact original `custom_status` object (`text`, `emoji_id`, `emoji_name`, `expires_at`) or `null` in memory for the session.
- update: `PATCH {api}/v1/users/@me/settings` with `{ "custom_status": { "text": "…" } }` only; the online `status` field is not sent or changed.
- restore: on playback stop, provider disable, or plugin disable/unload, `PATCH` with `{ "custom_status": <exact original or null> }`.
- rate limit: 20 settings updates/10 seconds; updates coalesce to the latest desired status with one request in flight.
- custom status text max 128 chars; links/blocked text may be filtered by Fluxer; no artwork, buttons, URLs, listening stats or timer.

### stoat custom status

- token header: `X-Session-Token: <token>`.
- snapshot/validate: `GET https://api.stoat.chat/users/@me`; stores prior `status.text` (if non-empty) for the session.
- update: `PATCH https://api.stoat.chat/users/@me` with `{ "status": { "text": "…" } }`; `presence` is omitted so online status is unchanged. text max 128 chars.
- restore: prior non-empty status text is restored with `{ "status": { "text": "<prior>" } }`; if there was none, clears with `{ "remove": ["StatusText"] }`.
- rate limit: 2 PATCH requests/10 seconds; the provider throttles to at most one PATCH per 5 seconds, coalesces to the latest snapshot, keeps one request in flight and uses its own timer. restore on stop/disable is attempted immediately best-effort.
- 401/403/429 errors are shown as safe status text without tokens or response bodies; never logged with tokens or bodies.

### providers and ORP

- Fluxer and Stoat share the `PresenceProvider` abstraction in `src/providers/custom-status.ts`; future Discord alternatives or an ORP provider can plug into the same slot without changing Discord rich presence.
- ORP is not supported as a network provider. `src/orp.ts` exports a pure `toOrpMusicPresence` mapper for the abandoned 2019/2021 `orp:music` `MusicPresence` shape, for a future local/orp bridge to consume; the worker never calls a network ORP endpoint. see [docs/OPEN_RICH_PRESENCE.md](./docs/OPEN_RICH_PRESENCE.md).

## privacy

- **discord:** no Discord token, no OAuth, no login, no `Connect()`. the Discord provider never talks to Discord directly; it calls the host's `api.DiscordPresence`, `api.Playback`, `api.Queue`, `api.History` and `api.Settings` shims. what leaves the plugin: title, artist, optional album, playback state/times, optional public http(s) artwork URL, optional button labels/URLs from settings, and optional compact history summary.
- **fluxer/stoat tokens:** user session tokens have full account access. only tokens you enter yourself are used; they are stored in plugin-scoped settings as plaintext (the plugin SDK has no vault yet; a host vault is future work). they are sent only to the respective service API through the host's `api.Http.fetch` with the scoped permission `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`. tokens are never written to logs, status diagnostics, errors or Discord presence; response bodies are never logged or surfaced in status.
- **network access:** the only network calls are through the host's `api.Http.fetch` by the Fluxer/Stoat providers (Fluxer discovery/settings and Stoat `/users/@me`); there is no raw `fetch`, `XMLHttpRequest`, `WebSocket`, or Tauri/Android bridge in the plugin. the Discord provider makes no network calls at all.
- **history:** only `api.History.getSummary('all', 1)` is called when **share listening stats** is on; only the compact summary string (≤64 chars) is sent to Discord; errors are swallowed.
- **settings and permissions:** plugin-scoped settings only (`plugin.sonarium-plugin-mobile-rpc.*`). declared permissions: `discord-presence`, `playback`, `queue`, `history`, and the scoped `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`. no `storage`, `credentials`, unscoped `network` or other grants.

## limitations

- **android only; not for desktop.** the host `api.DiscordPresence` capability is android-only and its native Discord Social SDK bridge ships in sonarium 1.0.9+; sonarium's existing desktop Discord integration is separate and not this plugin.
- **phoenix:** official Phoenix switched inside the official client (`com.discord` Nitro early access) is supported; side-by-side Phoenix (`com.discord.phoenix`) is not bound by the official Social SDK and needs future host-side Android Binder binding for `com.discord.socialsdk.rpc.IDiscordRpcService` across package candidates. Phoenix has no Flux/`LOCAL_ACTIVITY_UPDATE` plugin surface; see [integrations/phoenix/README.md](./integrations/phoenix/README.md).
- **fluxer/stoat are custom status, not rich presence.** no artwork, buttons, clickable links, listening stats or elapsed/remaining timer; text is capped at 128 Unicode chars and may be filtered by the service; paused has no timer.
- **token and restore caveats:** Fluxer/Stoat tokens live in plaintext plugin settings until a host vault exists. the previous status snapshot is kept in memory per session; a process crash/kill before restore can leave the sonarium status behind until changed manually or on a later successful session. Stoat PATCH is throttled (2/10s, 5s minimum spacing) and restore on disable is best-effort and may fail with a status error if rate-limited.
- **service behavior:** Fluxer discovery/API availability and custom-status link/blocked-text behavior are controlled by Fluxer; 401/403/429 failures are reported safely. Stoat PATCH/`remove` semantics follow the API contract; if status clearing behavior changes, restore best-effort may leave text.
- **orp:** no active public standard exists; only a pure legacy-shape helper is provided and no ORP network support is advertised.
- album art requires a public http(s) track artwork URL; local-file artwork and invalid URLs are omitted, with no upload.
- listening stats depend on history availability; only the 64-char summary is sent and numeric totals are not populated.
- `trackUrl` and more than two buttons are not configurable or sent. paused Discord readout is fixed host-generated text and does not advance.
- Discord ownership is last-writer-wins; another plugin can overwrite presence and clear is owner-only.
- modded Discord clients (Aliucord, Raincord, Valenced, Unbound) are not reachable through `api.DiscordPresence`; only separate optional companion scaffolds exist in `integrations/`.

## development

requires node 22.12+ (or 24+) and npm.

```sh
npm install
npm run type-check
npm test
npm run build
```

`npm run build` validates the manifest, scans source and bundle for forbidden APIs (only the host `api.Http.fetch` is allowed for provider network calls), bundles `src/index.ts` with esbuild (CommonJS, ES2022, browser platform, SDK/React external), and writes the community-plugin layout:

```text
dist/sonarium-plugin-mobile-rpc/0.2.1/index.js
dist/sonarium-plugin-mobile-rpc/0.2.1/plugin.zip   # package.json + index.js (+ assets/)
```

it prints the zip SHA-256. the zip's `package.json` has `"main": "index.js"`; the repo manifest keeps `"main": "src/index.ts"` for source builds. `dist/` is checked in like the community registry's built output so the current zip can be downloaded directly; rerun `npm run build` after changing `src/`.

the tests cover metadata mapping, artwork URL filtering, button/stats normalization and settings updates, pause/resume/stop transitions, seek coalescing, missing host API and unavailable/throwing `getStatus()`, installed/signed-in/connecting host states and visible host reason, failing host calls, timer retry and backoff, legacy ownership rejection handling, cleanup on setting off/disable/unload, Fluxer discovery/PATCH/restore and 401 handling, Stoat headers/body/rate-limit coalescing/restore and 401 handling, custom-status truncation, provider toggle/cleanup behavior, no token leakage in logs/status, the ORP legacy-shape helper, and static checks that the source has no raw network or native escape hatches.

## license

AGPL-3.0-only. see [LICENSE](./LICENSE). the reference scaffolds under `integrations/` are original code under the same license; do not copy incompatible code (Aliucord/Rain managers, Rain's MPL-licensed sources, Sunbird's EUPL-1.2 sources, or other projects' code) into this repository. see [COMPATIBILITY.md](./COMPATIBILITY.md).
