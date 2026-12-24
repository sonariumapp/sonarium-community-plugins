# Sonarium E2E Encrypted Sync Plugin

Zero-knowledge, end-to-end encrypted (`AES-256-GCM`) library sync plugin for **Sonarium** (Desktop & Android) — **zero open ports, zero LAN server, zero telemetry**.

## Security Model
- **Cipher:** `AES-256-GCM` with a 256-bit random key (`crypto.getRandomValues`) and a fresh random 96-bit IV on every export/upload. Uses Web Crypto when available and falls back to a wire-compatible pure-JS `AES-256-GCM` implementation inside Sonarium's plugin sandbox.
- **Zero-knowledge:** Exported JSON snapshots and optional `https://` WebDAV/Nextcloud/S3 endpoints only ever receive authenticated ciphertext (`{ v: 1, alg: "AES-256-GCM", iv, ct }`).
- **Tamper & wrong-key detection:** `AES-GCM` 128-bit authentication tags reject any modified payload or mismatched key before merging.
- **Safe 2-way merge:** Playlists, tracks, and favorites are union-merged without overwriting existing items.

## Permissions
- `network` — optional 2-way `https://` WebDAV / relay sync via `api.Http.fetch`
- `playlists` — read, import, and merge playlists
- `favorites` — read and merge favorite tracks, albums, and artists
