# Open Rich Presence Protocol (ORP) status and compatibility helper

There is **no active public ORP standard** to integrate with today. This
repository does **not** advertise or implement full ORP support.

## what exists

- [`OpenRichPresence/ORP`](https://github.com/OpenRichPresence/ORP) is an
  abandoned 2019 idea/README describing a general Open Rich Presence standard.
  It contains no transport, authentication or client specification.
- [`OpenRichPresence/api`](https://github.com/OpenRichPresence/api) is a 2021
  prototype GraphQL API. Its `orp:music` `MusicPresence` type has:
  - `type: "orp:music"`, `provider: string`
  - `track: { name, length }` (length in whole seconds)
  - `artist: { name }`, `artists: [{ name }]`
  - `status: "PLAYING" | "PAUSED"`

  Track/artist URL fields in that prototype are documented as
  well-formed HTTPS URLs. There is no production server, no authentication
  scheme for third-party clients, and no player/transport spec.
- The active project called “ORP” today is the **Open Relay Protocol**
  (WebRTC signaling), which is unrelated to rich presence. Do not conflate the
  two.

## compatibility helper in this repo

`src/orp.ts` exports a pure mapping helper for a future local/orp bridge or
host integration; it is also re-exported from `src/index.ts`:

```ts
toOrpMusicPresence(snapshot, options?) => OrpMusicPresence | null
```

It maps a Sonarium `DiscordPresenceSnapshot` to the old `orp:music`
`MusicPresence` JSON shape:

- `title` → `track.name`
- `durationSeconds` → `track.length` (floored whole seconds; `0` if unknown)
- `isPlaying` → `status` (`PLAYING` / `PAUSED`)
- `artist` → `artist.name` and a single `artists` entry
- `provider` → `orp:music:sonarium` by default (overridable)
- `type` → `orp:music`
- URLs: `snapshot.trackUrl` (or `options.trackUrl`) and `options.artistUrl` are
  emitted only when they are valid `https:` URLs; `http:`/invalid URLs are
  omitted.

The helper makes **no network calls** and is not wired into the worker plugin's
provider loop. It is a documented compatibility mapping for a future
host/local bridge, not a claim of ORP support. A future provider could be added
under `src/providers/` (the plugin already uses a `PresenceProvider`
abstraction for Fluxer and Stoat custom status).
