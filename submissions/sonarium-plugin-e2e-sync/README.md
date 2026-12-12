# Sonarium E2E Encrypted Sync Plugin

Zero-knowledge, end-to-end encrypted (`AES-256-GCM`) library sync plugin for **Sonarium Desktop** — **zero open ports, zero LAN server, zero telemetry**.

## Security Model
- **Cipher:** Web Crypto `AES-256-GCM` with a 256-bit random key (`crypto.getRandomValues`) and a fresh random 96-bit IV on every export/upload.
- **Zero-knowledge:** Any synced file, optional `https://` WebDAV/Nextcloud/S3 endpoint, or optional **Sonarium API backend** (`/v1/sync/settings`) only ever receives authenticated ciphertext (`{ v: 1, alg: "AES-256-GCM", iv, ct }`).
- **Tamper & wrong-key detection:** `AES-GCM` authentication tags reject any modified payload or mismatched key before merging.
- **Safe 2-way merge:** Playlists, tracks, and favorites are union-merged without overwriting existing items.

## Local Install in Sonarium Desktop
1. Open **Sonarium Desktop → Plugins → Load from folder**.
2. Select `/home/mustrafa/Downloads/sonarium-plugin-e2e-sync`.
3. Enable **E2E Encrypted Sync** and open its Settings to copy your 256-bit key and export/import or configure an `https://` WebDAV URL.
