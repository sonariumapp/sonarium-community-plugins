# host contract: `api.DiscordPresence` + provider capabilities (Android)

This is the contract the plugin expects from Sonarium's Android plugin host. It
is not part of `@nuclearplayer/plugin-sdk` 2.12.0 yet. The plugin uses a narrow
local type (`src/discord.ts`) and only imports SDK types at compile time.

The host capability is **Android-only** and existing Sonarium desktop Discord
integration is separate; this plugin is not for desktop. Sonarium Android
1.0.9+ implements the extended `api.DiscordPresence` contract with a native
Discord Social SDK bridge over Android Binder; Fluxer/Stoat custom-status
providers use the host's existing `api.Http.fetch` capability with scoped
network access.

## capability and permission

- API domain: `api.DiscordPresence`
- Manifest permission: `discord-presence` is required explicitly, including for
  legacy plugins; the host rejects calls from a plugin that did not declare it.
- The plugin also declares `playback` and `queue`; those are known host
  domains used for playback/queue reads. listening stats and history are not
  requested or sent.
- For Fluxer/Stoat custom status, the plugin uses `api.Http.fetch` (host
  network capability) and declares the scoped permission:
  `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`.
  The host must enforce the scoped allowlist and reject calls to other hosts.
- The plugin does not declare unscoped `network`, `storage`, `credentials` or
  raw network APIs; tokens entered by the user are stored in plugin settings.

## provider capability table

| provider | kind | transport | account credential | host capability |
| --- | --- | --- | --- | --- |
| Discord Rich Presence (official `com.discord`, including official Phoenix switched inside the official client) | Rich Presence / activity | host `api.DiscordPresence` → native Discord Social SDK 1.10+ unauthenticated | none (official Discord app signed in; host owns app id) | Sonarium Android 1.0.9+ with native Discord Social SDK bridge |
| Side-by-side Phoenix (`com.discord.phoenix` via DiscordPhoenixPatcher/Sunbird) | none currently | official SDK is bound to `com.discord`; future host Binder service `com.discord.socialsdk.rpc.IDiscordRpcService` + package candidates | none | host-side future work; see [integrations/phoenix/README.md](./integrations/phoenix/README.md) |
| Fluxer | **custom status only** (not Rich Presence) | `api.Http.fetch` → discovery + `/v1/users/@me/settings` | user session token (`flx_…`, powerful full account access) | `api.Http.fetch` + scoped network |
| Stoat (formerly Revolt) | **custom status only** (not Rich Presence) | `api.Http.fetch` → `/users/@me` | user session token (`X-Session-Token`, powerful full account access) | `api.Http.fetch` + scoped network |
| Aliucord / Raincord / Valenced / Unbound | separate mods | not reachable via `api.DiscordPresence` | — | separate companion scaffolds/docs only |
| ORP (Open Rich Presence Protocol) | no active public standard | no network provider; pure legacy-shape helper only | — | none; see [docs/OPEN_RICH_PRESENCE.md](./docs/OPEN_RICH_PRESENCE.md) |

## Discord `api.DiscordPresence` types

```ts
type DiscordPresenceButton = {
  label: string;             // trimmed, 1..32 characters
  url: string;               // http(s), <= 512 characters
};

type DiscordPresenceListeningStats = {
  summary?: string;          // compact text, <= 64 characters
  totalPlays?: number;       // optional non-negative integer
  artistPlays?: number;      // optional non-negative integer
};

type NowPlayingSnapshot = {
  title: string;             // trimmed, 1..128 characters
  artist: string;            // trimmed, 1..128 characters
  album?: string;            // trimmed, 1..128 characters; omitted when empty
  artworkUrl?: string;       // http(s) URL for Discord large_image
  trackUrl?: string;         // http(s) URL mapped to clickable details_url (max 256)
  artistUrl?: string;        // http(s) URL mapped to clickable state_url (max 256)
  albumUrl?: string;         // http(s) URL mapped to assets.large_url (max 256)
  buttons?: DiscordPresenceButton[]; // max 2
  isPlaying: boolean;
  positionSeconds?: number;  // finite, >= 0, whole seconds in practice
  durationSeconds?: number;  // finite, > 0; omitted when unknown
  startedAt?: number;        // Unix seconds; only sent while isPlaying
};

type DiscordPresenceHostStatus = {
  available: boolean;        // Android host build has working native Discord RPC
  reason?: string;           // why unavailable / additional diagnostic
  endpoint?: string;         // e.g. "discord-social-sdk/1.10 (android)"
  applicationId?: string;    // core setting integrations.discord.applicationId
  connected?: boolean;       // native Discord session is up
  installed?: boolean;       // official com.discord package is installed
  signedIn?: boolean;        // Discord app signed in
  enabled?: boolean;         // host-side integration switch
  ownerPluginId?: string | null; // plugin that most recently published presence
  lastError?: string;
};

interface DiscordPresenceAPI {
  setNowPlaying(snapshot: NowPlayingSnapshot): Promise<void>;
  clear(): Promise<void>;
  getStatus(): Promise<DiscordPresenceHostStatus>;
}
```

All arguments and return values must be plain JSON (the worker RPC layer
already enforces this with `toPlainJsonArgs` / `toPlainJson`). The plugin
filters/normalizes optional fields before calling `setNowPlaying`: invalid
artwork/track URLs are omitted rather than failing the whole update, invalid or
empty-URL buttons are dropped, labels are capped at 32 chars, URLs at 512 chars,
and link URLs at 256 chars.

## `startedAt`, timestamps and paused presence

`startedAt` is the Unix second at which the current track's position `0`
happened: `floor(nowSeconds) - positionSeconds`. While playing, the host maps
it to Discord's `timestamps.start` and, when `durationSeconds` is present,
`timestamps.end = startedAt + durationSeconds`. The host may recompute this
from `positionSeconds` with its own clock, but must not accept a future
`startedAt`. The plugin never sends a future timestamp.

When `isPlaying` is false, the plugin omits `startedAt` and still sends
`positionSeconds` and `durationSeconds`. Because Discord timestamps advance on
their own, the host renders a **fixed** elapsed/remaining readout in the Discord
state line for paused presence (for example
`Artist · Paused · 1:23 / 3:45`). The plugin's status text reflects this:
`Paused — showing a fixed elapsed/remaining time.`

## extended snapshot fields

- `artworkUrl`: public http(s) URL from the current item's track artwork
  (`track.artwork.items[0].url` after filtering). The host maps it to Discord
  `large_image` (resolving/storing as needed). Invalid/non-http(s) URLs are
  omitted by the plugin; the host validates and rejects invalid artwork URLs.
- `trackUrl`, `artistUrl`, `albumUrl`: optional http(s) URLs (max 256);
  mapped to `details_url`, `state_url` and `assets.large_url`. the plugin
  builds MusicBrainz or Discogs search links locally from track metadata and
  points the song and album lines at the same release search page.
- `buttons`: up to 2 `{ label, url }` entries from plugin settings; label
  trimmed/capped at 32 chars (fallback `Sonarium`), URL http(s) and <= 512
  chars, invalid entries dropped, empty URL hides the button. Host maps them to
  Discord buttons and must reject invalid button input.
- `listeningStats`: optional object. The plugin sends `summary` derived from
  `api.History.getSummary('all', 1)` (first non-empty line after the first
  colon, whitespace collapsed, max 64 chars) when **Share listening stats** is
  enabled. The host appends the formatted stats to the Discord state line,
  keeping `summary` to <= 64 chars; `totalPlays` / `artistPlays` are accepted by
  the contract but the plugin does not populate them. History errors/missing
  API/empty summaries are ignored silently by the plugin.

## Discord method semantics

### `getStatus()`

- Should resolve, even when RPC is unsupported: return
  `{ available: false, reason?: string }` instead of throwing. The plugin also
  treats a rejected `getStatus()` as unavailable, so either way it shows
  `Unavailable — host build does not include Discord RPC support.` and stops
  sharing.
- `available` describes whether this Android host build provides the native
  Discord bridge. It must stay `true` even if the Discord app is currently
  closed or signed out; put that transient state in `installed` / `signedIn` /
  `connected` / `enabled` / `reason`. If `available` is false the plugin will
  not subscribe to Discord playback updates or attempt Discord presence updates
  (Fluxer/Stoat providers can still run).
- `installed` (official `com.discord` package present), `signedIn` and
  `connected` are shown as distinct status lines: not installed, not signed
  in, or connecting/waiting for Discord. Any host `reason` is displayed both in
  the status line when not ready and in the endpoint diagnostic while
  `available` is true, using the local Binder handshake that does not require
  Google Play services.
- `available` false, a missing `api.DiscordPresence` object or a partial object
  (missing any method) all degrade to the same unsupported status; the plugin
  does not throw.
- `applicationId` reports the host's core setting
  `integrations.discord.applicationId` (default `1038970224050962582`,
  configurable in Sonarium **Preferences → Integrations**). The plugin only
  displays it in the endpoint diagnostic; it cannot choose or override it.
- `ownerPluginId` is informational. The host is last-writer-wins: the plugin
  that most recently called `setNowPlaying` becomes the current owner. If the
  reported owner is another plugin, the plugin displays `owned by <id>` in the
  endpoint diagnostic and does not treat it as an error.

### `setNowPlaying(snapshot)`

- Validate and normalize the payload. Reject invalid input with an `Error` that
  has a stable `.code` (e.g. `discord-presence-invalid`); the plugin only shows
  `error.message`. Invalid optional artwork/button fields should be filtered by
  the plugin; the host still validates.
- **Last-writer-wins ownership:** any plugin authorized with
  `discord-presence` may publish; it becomes `ownerPluginId`. Do not reject a
  second plugin merely because another plugin was the previous owner. (Legacy
  single-owner hosts returned `discord-presence-owned`; the plugin treats that
  code as informational and never displays it as an error.)
- Own rate limiting and coalescing. Resolve accepted calls even if the Discord
  update is throttled/debounced; always apply the latest snapshot. Reject only
  when the native bridge cannot accept the update (Discord missing/not signed
  in, SDK error, no longer available).
- Map `isPlaying: true` to details/state with Discord timestamps; map
  `isPlaying: false` to a paused activity without timestamps and with the fixed
  elapsed/remaining readout in the state line. Map `artworkUrl`, `trackUrl`,
  `artistUrl`, `albumUrl` and `buttons`
  when present and valid.
- The plugin already coalesces natural ticks and only sends on meaningful
  changes (track, status, seek beyond 3s, duration, artwork, buttons, links).
  Do not rely on that for rate limiting; the host is still the authority.

### `clear()`

- Idempotent. Clears the current presence with `ClearRichPresence` and releases
  ownership. **Only clears when the caller is the current owner**; if another
  plugin is `ownerPluginId`, leave its presence alone and resolve as a no-op.
  Resolves even if there was nothing to clear.
- The plugin calls `clear()` on stop/no current item, on toggling the setting
  off, and on `onDisable` / `onUnload`. The host should also clear presence if
  a plugin worker is torn down without a clean hook call (when it owns it).

## Android platform and application id

- The host exposes `api.DiscordPresence` on **Android only**. It is backed by
  the native Discord Social SDK 1.10+ bridge (`SetApplicationId`,
  `UpdateRichPresence`, `ClearRichPresence`, unauthenticated flow, no
  `Connect()`, no OAuth, no user token).
- Sonarium Android **1.0.9+** ships the native Android bridge; 1.0.7/1.0.8 and
  older builds have no `api.DiscordPresence` (or return `{ available: false,
  reason }`) and the plugin shows the unsupported status. The bridge uses a
  local Android Binder handshake to official `com.discord`, so Google Play
  services are not required. On PonyDroidOS R (crDroid/Android 11) for Kyocera
  GRATINA KYF42 the same path applies when Discord is installed and signed in;
  expect low-RAM/keypad UI caveats and no touchscreen.
- **Application id:** host core setting `integrations.discord.applicationId`
  (default `1038970224050962582`), editable in Sonarium **Preferences →
  Integrations**. It is never passed through this API.
- The native bridge must handle Discord being absent/closed/signed out and
  report it through `getStatus()` / rejected calls rather than crashing.
- Existing Sonarium desktop Discord integration is separate and is not exposed
  by this plugin.

### Phoenix compatibility (host side)

- Normal official Discord (`com.discord`) and official Phoenix when switched
  inside the official client (same `com.discord` package, Nitro early access)
  use the same host Social SDK path and are supported when the native bridge is
  present.
- Side-by-side Phoenix (`com.discord.phoenix` from
  [Vendicated/DiscordPhoenixPatcher](https://github.com/Vendicated/DiscordPhoenixPatcher)
  or Sunbird) is **not bound** by the official Social SDK, which targets
  `com.discord`. Host-side future work would need to bind Android Binder
  service `com.discord.socialsdk.rpc.IDiscordRpcService` for package candidates
  (`com.discord`, `com.discord.phoenix`, etc.) and handle their signatures.
- Phoenix has no Flux/`LOCAL_ACTIVITY_UPDATE` third-party plugin surface; do not
  pretend otherwise. Research notes (PR #25 RpcCacheProvider seeding
  FastCacheStore/CacheStore, open issue #72 logout after restart, browser-source
  note, Sunbird desktop-only/EUPL-1.2, PhoeCord Android unreleased) are in
  [integrations/phoenix/README.md](./integrations/phoenix/README.md).

## Fluxer and Stoat custom-status provider contract

These are **not** Rich Presence and do not use `api.DiscordPresence`; they use
the host's `api.Http.fetch` with scoped network permission. They run even when
the Discord host capability is missing/unavailable.

- **Authorization:** only user-entered session tokens from plugin password
  settings. Never request OAuth state, bot tokens, Discord tokens or pose as
  the official app. Fluxer requires a token starting with `flx_`; OAuth/bot
  tokens are rejected for settings. Stoat uses `X-Session-Token`.
- **Snapshot/restore:** validate the token with a GET (`Fluxer
  /v1/users/@me/settings`, `Stoat /users/@me`) and keep the prior status in
  memory for the session. Restore on playback stop, provider disable, or
  plugin disable/unload:
  - Fluxer: restore the exact original `custom_status` object (`text`,
    `emoji_id`, `emoji_name`, `expires_at`) or `null`.
  - Stoat: restore prior status text, or clear via
    `{ "remove": ["StatusText"] }` when there was none.
  - Best-effort: a crash before restore can leave the Sonarium status; document,
    do not persist tokens/status in logs.
- **Updates:** coalesce to the latest snapshot and keep one request in flight.
  Fluxer `PATCH /v1/users/@me/settings` sends only
  `{ custom_status: { text } }` (do not send/change online `status`; 20
  updates/10s limit). Stoat `PATCH /users/@me` sends only
  `{ status: { text } }` without `presence`; throttle to at most one PATCH per
  5 seconds (2 PATCH/10s limit).
- **Text:** `🎧 {title} — {artist}` playing, `⏸ {title} — {artist}` paused,
  Unicode-safe truncation to 128 chars; no artwork/buttons/URLs/stats/timer.
- **Errors/privacy:** map HTTP 401/403/429 to safe status text with the status
  code only; never include tokens or response bodies in status or logs. Tokens
  are stored in plaintext plugin settings for now; recommend a host vault in
  the future.
- **Scoped network:** host must allow only
  `fluxer.com`, `*.fluxer.com`, `fluxer.app`, `api.fluxer.app`,
  `api.stoat.chat` for this plugin; Fluxer discovery
  `https://fluxer.com/.well-known/fluxer` → `endpoints.api_public` with fallback
  `https://fluxer.com/api`.

## ORP note

There is no active public Open Rich Presence Protocol standard; the only exact
project is the abandoned 2019/2021 `OpenRichPresence/*` README + GraphQL
prototype. This plugin does not advertise ORP support and makes no ORP network
calls. `src/orp.ts` exports a pure `toOrpMusicPresence` mapping helper for a
future local/bridge integration; see
[docs/OPEN_RICH_PRESENCE.md](./docs/OPEN_RICH_PRESENCE.md).

## compatibility with modded Discord clients

`api.DiscordPresence` is the **official Discord Android only** path: the host's
native Discord Social SDK bridge talks to the installed, signed-in official
`com.discord` app. A worker plugin cannot inject into another client mod, and
the Discord provider makes no network calls.

| client | routes through `api.DiscordPresence`? | companion path |
| --- | --- | --- |
| Official Discord Android (`com.discord`) | yes, in Sonarium Android 1.0.9+ | none needed |
| Official Phoenix switched inside official client (`com.discord`) | yes, same host SDK path | none needed |
| Side-by-side Phoenix (`com.discord.phoenix`) | no; host Binder/package-candidate future work | docs only in `integrations/phoenix/` |
| Aliucord / Aliucord Manager | no; installer/patcher only, no presence API | none |
| Raincord | no; different client bundle, built-in plugins only | `integrations/raincord/` reference (upstream PR required) |
| Valenced | no; separate `app.valenced` package or rooted hooks | `integrations/valenced/` external JS plugin scaffold |
| Unbound | no; in-client addon dispatches `LOCAL_ACTIVITY_UPDATE` | `integrations/unbound/` addon scaffold |

For the modded clients, the optional companion plugins are **separate from
this contract and not enabled by the main plugin**. They require an additional
opt-in host capability that this repo does not implement: a loopback-only HTTP
endpoint `GET http://127.0.0.1:38471/api/v1/presence` returning JSON
`{ schemaVersion: 1, status: "playing"|"paused"|"stopped", track, positionMs,
durationMs, updatedAtMs }`. The exact schema, polling/diff/clear behaviour and
security constraints are in
[`integrations/LOCAL_BRIDGE.md`](./integrations/LOCAL_BRIDGE.md); the
compatibility matrix and licensing/ToS caveats are in
[COMPATIBILITY.md](./COMPATIBILITY.md).

Host notes for that optional bridge:

- Bind `127.0.0.1` only, serve `Cache-Control: no-store`, and keep the endpoint
  off unless the user explicitly enables companion sharing.
- Do not expose Discord tokens, OAuth state, `account-token`, or debugger/eval
  sockets. The bridge is read-only Sonarium playback state.
- If the host does not provide the bridge, official `api.DiscordPresence`
  behaviour is unchanged and companions stay unconfigured/unavailable.
- The bridge does not replace `getStatus`/`setNowPlaying`/`clear`, ownership, or
  host rate limiting for the main plugin.

See [COMPATIBILITY.md](./COMPATIBILITY.md) for the per-client matrix, host
capability requirements, license discrepancies (Aliucord/Rain managers OSL-3.0,
Rain MPL-2.0 vs BSD-3-Clause, Valenced GPL/AGPL, Unbound GPL-3.0 vs this repo's
AGPL-3.0-only, Sunbird EUPL-1.2) and the caveat that modded Discord clients
violate Discord's Terms of Service. Companion scaffolds are reference/untested
and are not published.

## plugin-side behaviour (for reference)

- Off by default for Discord, Fluxer and Stoat independently. Registers settings
  and probes `getStatus()` until enabled.
- On enable: calls `getStatus()`, loads all settings, subscribes to
  `api.Playback.subscribe`, `api.Queue.subscribeToCurrentItem`, the enabled
  setting, link/button settings, and the Fluxer/Stoat enable/token settings;
  starts enabled providers (token validation + initial snapshot), does an
  immediate sync, and publishes diagnostics via plugin-scoped settings `status`,
  `endpoint`, `fluxerStatus` and `stoatStatus`.
- Each sync builds the snapshot, optionally reads
  applies valid artwork/buttons/link URLs for Discord, dispatches the
  custom-status text to active Fluxer/Stoat providers, coalesces natural ticks,
  deduplicates Discord snapshots, and retries Discord failures with a 15 second
  minimum backoff plus a scheduled retry timer while sharing is enabled (cleared
  on success, disable and unload). `installed`, `signedIn`, `connected`,
  `enabled` and host `reason` are parsed and displayed. Legacy
  `discord-presence-owned` errors are informational, never shown as status
  errors, and retried.
- On failure: catches every rejection; shows `Error — <message>` for real host
  errors; provider errors show only safe HTTP status messages; never logs
  tokens or response bodies; never lets an error escape a lifecycle hook.
- On cleanup: unsubscribes all playback/queue/settings listeners, waits for an
  in-flight sync, calls Discord `clear()` (owner-only on host), stops
  Fluxer/Stoat providers (best-effort restore of their previous status), and
  writes disabled/off diagnostics.
