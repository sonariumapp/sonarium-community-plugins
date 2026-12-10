# Sonarium Internet Archive plugin

Stream and download public audio from [archive.org](https://archive.org) inside
Sonarium.

The plugin registers two providers:

- **Internet Archive** (`metadata`) — searches archive.org audio items and maps
  them to Sonarium tracks.
- **Internet Archive** (`streaming`) — resolves the best public audio file of an
  item to a playable HTTPS URL.

Search uses the archive.org advanced search API (`/advancedsearch.php`) and
resolution uses the item metadata API (`/metadata/<identifier>`). Playback and
downloads go straight to `https://archive.org/download/<identifier>/<file>`,
which supports HTTP range requests, so seeking and downloads work in the
Android app.

## file preference

Only public files are resolved. When an item has several audio files the plugin
picks, in order:

1. FLAC (including 24-bit FLAC)
2. VBR MP3
3. MP3
4. ALAC, WAV, Ogg Vorbis, Opus, AAC/M4A

Items without a public audio file fail with a clear error instead of returning a
private or non-audio URL.

## permissions

- `network:archive.org` — all requests go through `api.Http.fetch`.
- `downloads` — resolved URLs can be downloaded by the host.

Platforms: desktop and Android. The plugin does not use DOM APIs, Node built-ins
or storage.

## development

```sh
npm run validate
npm run check
```
