# compatibility matrix

This repository ships one Android worker plugin (**Sonarium Mobile RPC**,
`sonarium-plugin-mobile-rpc`) with three independent providers (Discord Rich
Presence via the host, Fluxer custom status, Stoat custom status), plus
**separate, optional companion scaffolds** under
[`integrations/`](./integrations/) for Discord Android client mods. Mobile
only: desktop Discord integration is separate and not this plugin. Companion
scaffolds are not part of `plugin.zip`, are not loaded or enabled by the main
plugin, and are not published anywhere.

Research snapshot: 2026-12-31. Client mods and services change quickly; verify
API names, versions and licenses upstream before building or shipping anything.

## provider capability table (main plugin)

| provider | capability | transport / credential | notes |
| --- | --- | --- | --- |
| **Discord Rich Presence** | Rich Presence / activity with artwork, buttons, clickable track link (contract), listening stats | Host `api.DiscordPresence` → Android Discord Social SDK 1.10+ unauthenticated; no token/OAuth | Official `com.discord` only; native Binder bridge ships in Sonarium Android 1.0.9+. Host app id from Preferences → Integrations |
| **Fluxer** | **custom status only** (not Rich Presence) | Host `api.Http.fetch`; user session token starts `flx_`, raw `Authorization`; discovery `.well-known/fluxer` → `api_public`, fallback `https://fluxer.com/api`; `GET/PATCH /v1/users/@me/settings` with `{ custom_status: { text } }` | 128 chars max; no artwork/buttons/links/stats/timer; restores exact original `custom_status`/null; 20 settings updates/10s coalesced. Off by default |
| **Stoat** (formerly Revolt) | **custom status only** (not Rich Presence) | Host `api.Http.fetch`; user session token header `X-Session-Token`; `GET/PATCH https://api.stoat.chat/users/@me` with `{ status: { text } }` (no `presence`) | 128 chars max; restores prior text or `{ remove: ["StatusText"] }`; PATCH throttled (2/10s, 5s min spacing) coalesced. Off by default |
| **ORP** (Open Rich Presence Protocol) | not supported as a network provider | No active public standard; old 2019 README idea + 2021 GraphQL prototype (`orp:music` `MusicPresence`) | Pure `toOrpMusicPresence` mapping helper only for a future bridge; see [docs/OPEN_RICH_PRESENCE.md](./docs/OPEN_RICH_PRESENCE.md). Do not advertise full ORP support |

Fluxer/Stoat tokens are powerful user session tokens (full account access),
entered by the user, stored in plaintext plugin settings (host vault is future
work), never logged/placed in status, and sent only through `api.Http.fetch`
with scoped `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`.

## client compatibility matrix

| Discord client | What it is | Presence mechanism | Main plugin support | Companion integration | License / caveats |
| --- | --- | --- | --- | --- | --- |
| **Official Discord for Android** (`com.discord`) | Official Android client, installed and signed in | Host-side native Discord Social SDK 1.10+ unauthenticated Rich Presence (`api.DiscordPresence`) | **Supported** in Sonarium Android 1.0.9+ with `api.DiscordPresence` and `discord-presence` | None needed | Official path. No OAuth, user token or `Connect()`. Host app id from Preferences → Integrations. Respect Discord ToS/rate limits |
| **Official Phoenix switched inside official client** (Nitro early access, same `com.discord` package) | Early-access Phoenix UI running inside the official package | Same host Social SDK path as official `com.discord` | **Supported** with the existing host capability | None needed | Same package; no separate integration. See below for side-by-side Phoenix |
| **Side-by-side Phoenix** (`com.discord.phoenix` via [DiscordPhoenixPatcher](https://github.com/Vendicated/DiscordPhoenixPatcher) / [Sunbird](https://sunbird.tools)) | Separate-package Phoenix install/patcher | Official Social SDK targets `com.discord`; host would need to bind Android Binder service `com.discord.socialsdk.rpc.IDiscordRpcService` for package candidates (`com.discord`, `com.discord.phoenix`, etc.) | **Not supported** — host-side limitation/future work | Docs only: [integrations/phoenix/README.md](./integrations/phoenix/README.md). No fake plugin scaffold; **no `LOCAL_ACTIVITY_UPDATE`/Flux in Phoenix** | Research notes: `RpcCacheProvider` PR #25 seeds FastCacheStore/CacheStore; open bug #72 logout after restart; browser-source note. Sunbird is desktop-only, EUPL-1.2, no mobile presence API, issue #622 open for RPC cache; PhoeCord Android unreleased |
| **Aliucord / Aliucord Manager** | Manager installs/patches Aliucord (Discord 126.21) | No public presence/RPC API; Manager has no RPC/presence facility | **Not supported** | None possible; [integrations/aliucord/README.md](./integrations/aliucord/README.md) | Aliucord Manager OSL-3.0, incompatible with this repo's AGPL-3.0-only; do not copy code |
| **Raincord** (`codeberg.org/raincord/rain`) | Discord Android client mod with built-in plugins | Built-in `richpresence`/`multiscrobbler` dispatch internal Flux `LOCAL_ACTIVITY_UPDATE` | **Not supported** — different bundle; no external RPC endpoint | Reference built-in plugin scaffold in [integrations/raincord/](./integrations/raincord/README.md); no third-party loader, upstream PR required | `LICENSE` MPL-2.0 vs `package.json` BSD-3-Clause discrepancy; managers/loaders OSL-3.0. Do not use debugger eval WebSocket as presence API; do not copy reference code |
| **Valenced** (`github.com/Valenced/Valenced`) | Discord Android client mod; unrooted `app.valenced`, rooted hooks official `com.discord` | External JS plugin SDK (manifest format 1) dispatches `LOCAL_ACTIVITY_UPDATE` via `Dispatcher` | **Not supported** | External JS plugin scaffold in [integrations/valenced/](./integrations/valenced/README.md) polling loopback bridge | Main/bundle GPL-3.0, patches AGPL-3.0; plugins may use any license; no permission sandbox — users must trust plugin. Confirm license before publishing |
| **Unbound** (`https://unbound.rip`, `marioparaschiv/unbound`) | Discord mobile client mod/loader; addons via `@unbound-app/cli` / `@unbound-app/api` | Addons dispatch `flux.dispatch({ type: 'LOCAL_ACTIVITY_UPDATE', activity, socketId })`; need `LocalActivity` store; assets via `metro.findByProps('fetchAssetIds','getAssetIds')` | **Not supported** — public API is marketplace/catalog only | Addon scaffold in [integrations/unbound/](./integrations/unbound/README.md) polling loopback bridge | GPL-3.0 vs repo AGPL-3.0-only; original scaffold AGPL-3.0-only; confirm before marketplace submission; never add `account-token` |

## Phoenix details (host-side limitation)

- **Official package (`com.discord`):** normal Discord and official Phoenix
  switched in the official client both work through the existing
  `api.DiscordPresence` native Social SDK path.
- **Side-by-side (`com.discord.phoenix`):** the official Social SDK binds
  `com.discord`, not `com.discord.phoenix`. Supporting it requires host-side
  work to bind Android Binder service
  `com.discord.socialsdk.rpc.IDiscordRpcService` for candidate packages
  (`com.discord`, `com.discord.phoenix`, etc.). There is no plugin-side
  workaround and no Flux/`LOCAL_ACTIVITY_UPDATE` surface in Phoenix.
- **Reference notes:** [DiscordPhoenixPatcher](https://github.com/Vendicated/DiscordPhoenixPatcher)
  PR [#25](https://github.com/Vendicated/DiscordPhoenixPatcher/pull/25)
  (`RpcCacheProvider` seeding `FastCacheStore`/`CacheStore`), open issue
  [#72](https://github.com/Vendicated/DiscordPhoenixPatcher/issues/72) (logout
  after restart), and its browser-source loading note. [Sunbird](https://sunbird.tools)
  (`https://github.com/sunbird-tools/sunbird`) is a desktop-only mod (EUPL-1.2)
  whose presence is via desktop `gateway.onSend`/activity; it has no mobile
  presence API and issue [#622](https://github.com/sunbird-tools/sunbird/issues/622)
  is open for RPC cache. PhoeCord Android is unreleased.
- See [integrations/phoenix/README.md](./integrations/phoenix/README.md).

## device and ROM compatibility

| device / ROM | Android | notes |
| --- | --- | --- |
| **PonyDroidOS R on Kyocera GRATINA KYF42** | Android 11 (crDroid-based custom ROM) | 1GB RAM, flip phone, keypad only, no touchscreen. Official Discord `com.discord` works through the host Binder path when installed and signed in because the local Binder handshake does not require Google Play services. Fluxer/Stoat custom status works through host `api.Http.fetch`. Low RAM may cause background Discord to be killed and the keypad UI limits interaction. Not hardware-tested in this repository; based on the host contract. |

## what the host must provide

1. **Discord path (Android only):** a Sonarium Android build exposing
   `api.DiscordPresence` with `getStatus`, `setNowPlaying`, `clear`, guarded by
   `discord-presence` (plus `playback`, `queue`, `history`), backed by the
   Discord Social SDK 1.10+ unauthenticated Rich Presence against official
   `com.discord` through the local Binder handshake (Sonarium Android 1.0.9+).
   `getStatus()` also reports `installed`, `signedIn`, `connected`, `enabled`,
   `ownerPluginId`, `reason` and `lastError`. Host is last-writer-wins;
   `clear()` only clears current owner; app id is configured in Sonarium
   Preferences → Integrations. See [HOST_CONTRACT.md](./HOST_CONTRACT.md).
2. **Fluxer/Stoat custom status:** the host must expose `api.Http.fetch` with
   scoped network permission for this plugin:
   `network:fluxer.com,*.fluxer.com,fluxer.app,api.fluxer.app,api.stoat.chat`.
   Only user-entered session tokens are used; no Discord token or `account-token`.
3. **Modded-client path (companion integrations only):** optional opt-in
   loopback HTTP bridge `GET http://127.0.0.1:38471/api/v1/presence` reported
   as JSON; companions poll ~16 s and dispatch `LOCAL_ACTIVITY_UPDATE`
   themselves. Proposed contract in
   [`integrations/LOCAL_BRIDGE.md`](./integrations/LOCAL_BRIDGE.md); not
   implemented by this repo or main plugin. Hosts may leave it out.

## why there is no direct in-plugin support for modded clients

- A Sonarium worker plugin only has the RPC shims the host exposes. It cannot
  call the Android Social SDK or reach into another Android app's React
  Native/Flux internals. The Discord path is host-native; Fluxer/Stoat only use
  `api.Http.fetch` with scoped network.
- Aliucord Manager is only an installer/patcher, no presence API.
- Raincord has no third-party plugin loader; built-in plugins are compiled into
  the Rain bundle, so a bridge plugin requires an upstream PR.
- Valenced external plugins and Unbound addons run inside their Discord client
  mod and inject presence via `LOCAL_ACTIVITY_UPDATE`; no external OAuth/token
  API exists for that.
- Phoenix side-by-side is not bound by the official Social SDK; no plugin
  patch/Flux hack should be attempted. Phoenix has no `LOCAL_ACTIVITY_UPDATE`
  plugin surface.
- None of the companions uses OAuth, a Discord user token, Unbound
  `account-token`, Rain's debugger eval WebSocket, Valenced DevTools/eval socket,
  or Phoenix/Flux hooks. Do not add those as shortcuts.

## privacy and mobile limitations

- Companion integrations read only `http://127.0.0.1:<port>/api/v1/presence`;
  the host bridge must bind `127.0.0.1` only, send `Cache-Control: no-store`,
  and stay off unless opted in. Android Discord clients generally only publish
  Rich Presence while open/foregrounded; backgrounding can leave activity
  stale until cleared. Asset resolution is best-effort.
- Fluxer/Stoat are custom status text only (no artwork/buttons/links/stats/
  timers); Fluxer/Stoat tokens are plaintext plugin settings for now, full
  account access, never logged; previous status is restored best-effort from
  in-memory state (crash caveat). Fluxer custom-status links/blocked text may be
  filtered; Stoat PATCH is rate-limited 2/10 s.
- ORP is not actively standardized; the old prototype mapping is a pure helper
  only.

## licensing and terms-of-service caveats

- **This repository is AGPL-3.0-only** ([LICENSE](./LICENSE)). The Fluxer/Stoat
  providers, ORP helper and companion scaffolds are original code under the
  same license. Fluxer-rpc (GPL-3.0) and any other reference implementations
  were used as documentation only; no code copied.
- **Modded Discord clients violate Discord's Terms of Service** and can put
  accounts at risk. Supporting them here is compatibility documentation and
  reference code, not endorsement. Side-by-side Phoenix/modded clients carry the
  same caveat. Users choose to run them at their own risk.
- **Do not copy code from incompatible projects.** Aliucord Manager/loaders
  (OSL-3.0) must not be copied into this AGPL repo. Rain's own files are
  MPL-2.0 per its `LICENSE` (despite `package.json` saying BSD-3-Clause); its
  `richpresence`/`multiscrobbler` sources are reference reading only. Unbound is
  GPL-3.0; Valenced is GPL-3.0/AGPL-3.0 with plugin docs allowing any license;
  Sunbird is EUPL-1.2. Original scaffold code here can be shared only after
  confirming license compatibility and the upstream project's contribution
  terms.
- **Not verified against real devices or SDK builds.** The scaffolds under
  `integrations/` were not compiled against Unbound CLI/API, Valenced plugin
  CLI/SDK, or the Rain build, and were not published to any marketplace or
  repository. They are reference implementations of the bridge contract; expect
  to adapt import paths and build files for each upstream project. Phoenix is
  docs-only.
