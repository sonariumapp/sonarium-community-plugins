import React from 'react';
import type { NuclearPlugin, NuclearPluginAPI } from '@nuclearplayer/plugin-sdk';

const ENVELOPE_VERSION = 1;
const ALG = 'AES-256-GCM';

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const step = 0x4000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    let bin = '';
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
    chunks.push(bin);
  }
  return btoa(chunks.join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
  const norm = str.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function generateSyncKey(): string {
  const raw = new Uint8Array(32);
  globalThis.crypto.getRandomValues(raw);
  return bytesToBase64Url(raw);
}

// ---------- Pure-JS AES-256-GCM (FIPS 197 + NIST SP 800-38D) ----------
// Used automatically when globalThis.crypto.subtle is unavailable (such as
// Sonarium 1.0.5+'s plugin sandbox, which only exposes crypto.getRandomValues).

const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];

function xtime(b: number): number {
  return ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;
}

function expandAes256Key(key: Uint8Array): Uint8Array {
  const rk = new Uint8Array(240);
  rk.set(key);
  for (let i = 8; i < 60; i++) {
    const off = i * 4;
    let t0 = rk[off - 4];
    let t1 = rk[off - 3];
    let t2 = rk[off - 2];
    let t3 = rk[off - 1];
    if (i % 8 === 0) {
      const tmp = t0;
      t0 = AES_SBOX[t1] ^ AES_RCON[i / 8];
      t1 = AES_SBOX[t2];
      t2 = AES_SBOX[t3];
      t3 = AES_SBOX[tmp];
    } else if (i % 8 === 4) {
      t0 = AES_SBOX[t0];
      t1 = AES_SBOX[t1];
      t2 = AES_SBOX[t2];
      t3 = AES_SBOX[t3];
    }
    rk[off] = rk[off - 32] ^ t0;
    rk[off + 1] = rk[off - 31] ^ t1;
    rk[off + 2] = rk[off - 30] ^ t2;
    rk[off + 3] = rk[off - 29] ^ t3;
  }
  return rk;
}

function aes256EncryptBlock(rk: Uint8Array, input: Uint8Array, out: Uint8Array): void {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    s[i] = input[i] ^ rk[i];
  }
  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) {
      s[i] = AES_SBOX[s[i]];
    }
    // ShiftRows
    let tmp = s[1];
    s[1] = s[5];
    s[5] = s[9];
    s[9] = s[13];
    s[13] = tmp;

    tmp = s[2];
    s[2] = s[10];
    s[10] = tmp;
    tmp = s[6];
    s[6] = s[14];
    s[14] = tmp;

    tmp = s[15];
    s[15] = s[11];
    s[11] = s[7];
    s[7] = s[3];
    s[3] = tmp;

    // MixColumns (omitted on final round 14)
    if (round < 14) {
      for (let c = 0; c < 16; c += 4) {
        const a0 = s[c];
        const a1 = s[c + 1];
        const a2 = s[c + 2];
        const a3 = s[c + 3];
        const t = a0 ^ a1 ^ a2 ^ a3;
        s[c] = a0 ^ t ^ xtime(a0 ^ a1);
        s[c + 1] = a1 ^ t ^ xtime(a1 ^ a2);
        s[c + 2] = a2 ^ t ^ xtime(a2 ^ a3);
        s[c + 3] = a3 ^ t ^ xtime(a3 ^ a0);
      }
    }

    const roff = round * 16;
    for (let i = 0; i < 16; i++) {
      s[i] ^= rk[roff + i];
    }
  }
  out.set(s);
}

function readBe32(buf: Uint8Array, off: number): number {
  return ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0;
}

function writeBe32(buf: Uint8Array, off: number, val: number): void {
  buf[off] = (val >>> 24) & 0xff;
  buf[off + 1] = (val >>> 16) & 0xff;
  buf[off + 2] = (val >>> 8) & 0xff;
  buf[off + 3] = val & 0xff;
}

function gfMul(x: Uint8Array, y: Uint8Array): Uint8Array<ArrayBuffer> {
  const xw = [readBe32(x, 0), readBe32(x, 4), readBe32(x, 8), readBe32(x, 12)];
  let v0 = readBe32(y, 0);
  let v1 = readBe32(y, 4);
  let v2 = readBe32(y, 8);
  let v3 = readBe32(y, 12);
  let z0 = 0;
  let z1 = 0;
  let z2 = 0;
  let z3 = 0;

  for (let w = 0; w < 4; w++) {
    const word = xw[w];
    for (let bit = 31; bit >= 0; bit--) {
      if ((word >>> bit) & 1) {
        z0 = (z0 ^ v0) >>> 0;
        z1 = (z1 ^ v1) >>> 0;
        z2 = (z2 ^ v2) >>> 0;
        z3 = (z3 ^ v3) >>> 0;
      }
      const lsb = v3 & 1;
      v3 = ((v3 >>> 1) | (v2 << 31)) >>> 0;
      v2 = ((v2 >>> 1) | (v1 << 31)) >>> 0;
      v1 = ((v1 >>> 1) | (v0 << 31)) >>> 0;
      v0 = v0 >>> 1;
      if (lsb) {
        v0 = (v0 ^ 0xe1000000) >>> 0;
      }
    }
  }

  const out = new Uint8Array(new ArrayBuffer(16));
  writeBe32(out, 0, z0);
  writeBe32(out, 4, z1);
  writeBe32(out, 8, z2);
  writeBe32(out, 12, z3);
  return out;
}

function ghash(h: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  let y = new Uint8Array(16);
  for (let off = 0; off < ciphertext.length; off += 16) {
    const end = Math.min(off + 16, ciphertext.length);
    for (let i = 0; i < end - off; i++) {
      y[i] ^= ciphertext[off + i];
    }
    y = gfMul(y, h);
  }
  const lenBlock = new Uint8Array(16);
  const ctBits = ciphertext.length * 8;
  writeBe32(lenBlock, 8, Math.floor(ctBits / 0x100000000) >>> 0);
  writeBe32(lenBlock, 12, ctBits >>> 0);
  for (let i = 0; i < 16; i++) {
    y[i] ^= lenBlock[i];
  }
  return gfMul(y, h);
}

function gctr(rk: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint8Array(input.length);
  const cb = new Uint8Array(16);
  cb.set(iv, 0);
  let counter = 2;
  const ks = new Uint8Array(16);
  for (let off = 0; off < input.length; off += 16) {
    writeBe32(cb, 12, counter);
    counter = (counter + 1) >>> 0;
    aes256EncryptBlock(rk, cb, ks);
    const len = Math.min(16, input.length - off);
    for (let i = 0; i < len; i++) {
      out[off + i] = input[off + i] ^ ks[i];
    }
  }
  return out;
}

function aes256GcmEncryptJs(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array): Uint8Array {
  const rk = expandAes256Key(key);
  const h = new Uint8Array(16);
  aes256EncryptBlock(rk, new Uint8Array(16), h);

  const ciphertext = gctr(rk, iv, plaintext);
  const s = ghash(h, ciphertext);

  const j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;
  const tagMask = new Uint8Array(16);
  aes256EncryptBlock(rk, j0, tagMask);

  const out = new Uint8Array(ciphertext.length + 16);
  out.set(ciphertext, 0);
  for (let i = 0; i < 16; i++) {
    out[ciphertext.length + i] = s[i] ^ tagMask[i];
  }
  return out;
}

function aes256GcmDecryptJs(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  if (data.length < 16) {
    throw new Error('Encrypted payload is truncated.');
  }
  const rk = expandAes256Key(key);
  const h = new Uint8Array(16);
  aes256EncryptBlock(rk, new Uint8Array(16), h);

  const ctLen = data.length - 16;
  const ciphertext = data.subarray(0, ctLen);
  const tag = data.subarray(ctLen);

  const s = ghash(h, ciphertext);
  const j0 = new Uint8Array(16);
  j0.set(iv, 0);
  j0[15] = 1;
  const tagMask = new Uint8Array(16);
  aes256EncryptBlock(rk, j0, tagMask);

  let diff = 0;
  for (let i = 0; i < 16; i++) {
    diff |= tag[i] ^ (s[i] ^ tagMask[i]);
  }
  if (diff !== 0) {
    throw new Error('Authentication tag mismatch (wrong key or tampered data).');
  }
  return gctr(rk, iv, ciphertext);
}

function decodeSyncKey(base64UrlKey: string): Uint8Array<ArrayBuffer> {
  const raw = base64UrlToBytes(base64UrlKey);
  if (raw.length !== 32) {
    throw new Error('Sync key must be a 256-bit (32-byte) base64url key.');
  }
  return raw;
}

function getSubtleCrypto(): SubtleCrypto | null {
  const c = globalThis.crypto as (Crypto & { subtle?: SubtleCrypto }) | undefined;
  return c && c.subtle && typeof c.subtle.importKey === 'function' ? c.subtle : null;
}

async function encryptSnapshot(snapshot: unknown, base64UrlKey: string) {
  const rawKey = decodeSyncKey(base64UrlKey);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));

  const subtle = getSubtleCrypto();
  let ciphertext: Uint8Array;
  if (subtle) {
    const key = await subtle.importKey('raw', rawKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));
  } else {
    ciphertext = aes256GcmEncryptJs(rawKey, iv, plaintext);
  }

  return {
    v: ENVELOPE_VERSION,
    alg: ALG,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(ciphertext),
    exportedAt: new Date().toISOString(),
  };
}

async function decryptSnapshot(envelope: any, base64UrlKey: string) {
  if (!envelope || envelope.v !== ENVELOPE_VERSION || envelope.alg !== ALG) {
    throw new Error('Unsupported or invalid encrypted sync envelope.');
  }
  if (typeof envelope.iv !== 'string' || typeof envelope.ct !== 'string') {
    throw new Error('Encrypted sync envelope is missing iv or ct.');
  }
  const rawKey = decodeSyncKey(base64UrlKey);
  const iv = base64UrlToBytes(envelope.iv);
  if (iv.length !== 12) {
    throw new Error('Invalid AES-256-GCM IV length.');
  }
  const ct = base64UrlToBytes(envelope.ct);

  const subtle = getSubtleCrypto();
  let plainBytes: Uint8Array;
  if (subtle) {
    const key = await subtle.importKey('raw', rawKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    plainBytes = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  } else {
    plainBytes = aes256GcmDecryptJs(rawKey, iv, ct);
  }

  return JSON.parse(new TextDecoder().decode(plainBytes));
}

async function buildLibrarySnapshot(api: NuclearPluginAPI) {
  const index = await api.Playlists.getIndex();
  const playlists = [];
  for (const entry of index) {
    const pl = await api.Playlists.getPlaylist(entry.id);
    if (pl) {
      playlists.push(pl);
    }
  }
  const tracks = await api.Favorites.getTracks();
  const albums = await api.Favorites.getAlbums();
  const artists = await api.Favorites.getArtists();
  return {
    version: 1,
    generatedAtIso: new Date().toISOString(),
    playlists,
    favorites: { tracks, albums, artists },
  };
}

async function mergeLibrarySnapshot(api: NuclearPluginAPI, remote: any) {
  if (!remote || typeof remote !== 'object') {
    throw new Error('Invalid decrypted snapshot.');
  }
  const existingIndex = await api.Playlists.getIndex();
  const existingByName = new Map(
    existingIndex.map((e) => [e.name.trim().toLowerCase(), e.id]),
  );

  let playlistsImported = 0;
  let tracksMerged = 0;
  for (const pl of remote.playlists || []) {
    if (!pl || typeof pl.name !== 'string') {
      continue;
    }
    const existingId = existingByName.get(pl.name.trim().toLowerCase());
    if (!existingId) {
      await api.Playlists.importPlaylist(pl);
      playlistsImported++;
    } else if (Array.isArray(pl.items) && pl.items.length > 0) {
      const local = await api.Playlists.getPlaylist(existingId);
      const localKeys = new Set(
        (local?.items || []).map(
          (i) =>
            `${(i.track?.title || '').toLowerCase()}::${(i.track?.artists?.[0]?.name || '').toLowerCase()}`,
        ),
      );
      const missing = pl.items
        .map((i: any) => i.track)
        .filter((t: any) => {
          if (!t?.title) return false;
          const k = `${t.title.toLowerCase()}::${(t.artists?.[0]?.name || '').toLowerCase()}`;
          if (localKeys.has(k)) return false;
          localKeys.add(k);
          return true;
        });
      if (missing.length > 0) {
        await api.Playlists.addTracks(existingId, missing);
        tracksMerged += missing.length;
      }
    }
  }

  let favoritesAdded = 0;
  for (const entry of remote.favorites?.tracks || []) {
    if (entry?.ref && !(await api.Favorites.isTrackFavorite(entry.ref.source))) {
      await api.Favorites.addTrack(entry.ref);
      favoritesAdded++;
    }
  }
  for (const entry of remote.favorites?.albums || []) {
    if (entry?.ref && !(await api.Favorites.isAlbumFavorite(entry.ref.source))) {
      await api.Favorites.addAlbum(entry.ref);
      favoritesAdded++;
    }
  }
  for (const entry of remote.favorites?.artists || []) {
    if (entry?.ref && !(await api.Favorites.isArtistFavorite(entry.ref.source))) {
      await api.Favorites.addArtist(entry.ref);
      favoritesAdded++;
    }
  }

  return { playlistsImported, tracksMerged, favoritesAdded };
}

async function readResponseText(res: unknown): Promise<string> {
  if (res && typeof (res as Response).text === 'function') {
    return await (res as Response).text();
  }
  const body = (res as { body?: unknown })?.body;
  return typeof body === 'string' ? body : '';
}

function tryTriggerFileDownload(jsonText: string, filename: string): boolean {
  // Sonarium 1.0.5+'s plugin sandbox shadows `document` with a throwing proxy
  // and identifies itself via navigator.userAgent === 'sonarium-plugin'.
  if (typeof navigator !== 'undefined' && navigator.userAgent === 'sonarium-plugin') {
    return false;
  }
  try {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return false;
    }
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

async function tryWriteClipboard(text: string): Promise<boolean> {
  try {
    const clip = typeof navigator !== 'undefined' ? (navigator as any).clipboard : undefined;
    if (clip && typeof clip.writeText === 'function') {
      await clip.writeText(text);
      return true;
    }
  } catch {
    // Clipboard unavailable in sandbox or WebView
  }
  return false;
}

function createSyncWidget(api: NuclearPluginAPI) {
  return function E2eSyncView() {
    const [syncKey, setSyncKey] = React.useState('');
    const [relayUrl, setRelayUrl] = React.useState('');
    const [relayAuth, setRelayAuth] = React.useState('');
    const [snapshotJson, setSnapshotJson] = React.useState('');
    const [status, setStatus] = React.useState('');
    const [busy, setBusy] = React.useState(false);

    React.useEffect(() => {
      (async () => {
        let key = await api.Settings.get('syncKey');
        if (!key || typeof key !== 'string' || !key.trim()) {
          key = generateSyncKey();
          await api.Settings.set('syncKey', key);
        }
        setSyncKey(key.trim());
        setRelayUrl(String((await api.Settings.get('relayUrl')) || ''));
        setRelayAuth(String((await api.Settings.get('relayAuth')) || ''));
      })().catch(() => {});
    }, []);

    const saveKey = async (val: string) => {
      setSyncKey(val);
      await api.Settings.set('syncKey', val.trim());
    };

    const handleGenerateKey = async () => {
      const next = generateSyncKey();
      setSyncKey(next);
      await api.Settings.set('syncKey', next);
      setStatus('Generated new 256-bit AES-256-GCM sync key.');
    };

    const handleCopyKey = async () => {
      if (await tryWriteClipboard(syncKey)) {
        setStatus('Copied 256-bit sync key to clipboard.');
      } else {
        setStatus('Select and copy the key from the input box.');
      }
    };

    const handleExportFile = async () => {
      setBusy(true);
      try {
        let key = syncKey.trim();
        if (!key) {
          key = generateSyncKey();
          setSyncKey(key);
          await api.Settings.set('syncKey', key);
        }
        const snap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(snap, key);
        const serialized = JSON.stringify(envelope, null, 2);
        setSnapshotJson(serialized);

        const filename = `sonarium-sync-${new Date().toISOString().slice(0, 10)}.sonarium-sync.json`;
        const downloaded = tryTriggerFileDownload(serialized, filename);
        const summary = `${snap.playlists.length} playlists, ${snap.favorites.tracks.length} fav tracks`;
        if (downloaded) {
          setStatus(`Exported encrypted snapshot (${summary}).`);
        } else if (await tryWriteClipboard(serialized)) {
          setStatus(`Encrypted snapshot copied to clipboard and shown below (${summary}).`);
        } else {
          setStatus(`Encrypted snapshot ready below (${summary}) — select and copy the JSON.`);
        }
      } catch (err: any) {
        setStatus(`Export failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };

    const handleImportFile = (ev: any) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      setBusy(true);
      file
        .text()
        .then(async (raw: string) => {
          const snap = await decryptSnapshot(JSON.parse(raw), syncKey.trim());
          const res = await mergeLibrarySnapshot(api, snap);
          setStatus(
            `Decrypted & merged: +${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favorites.`,
          );
        })
        .catch((err: any) => {
          setStatus(`Import failed (wrong key or corrupt file): ${err?.message || String(err)}`);
        })
        .finally(() => {
          setBusy(false);
          ev.target.value = '';
        });
    };

    const handleImportText = async () => {
      const raw = snapshotJson.trim();
      if (!raw) {
        setStatus('Paste an encrypted snapshot JSON payload into the box first.');
        return;
      }
      setBusy(true);
      try {
        const snap = await decryptSnapshot(JSON.parse(raw), syncKey.trim());
        const res = await mergeLibrarySnapshot(api, snap);
        setStatus(
          `Decrypted & merged: +${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favorites.`,
        );
      } catch (err: any) {
        setStatus(`Import failed (wrong key or corrupt JSON): ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };

    const handleRelaySync = async () => {
      const endpoint = relayUrl.trim();
      if (!endpoint.startsWith('https://')) {
        setStatus('Enter an https:// WebDAV or relay URL first.');
        return;
      }
      setBusy(true);
      try {
        await api.Settings.set('relayUrl', endpoint);
        await api.Settings.set('relayAuth', relayAuth.trim());
        const key = syncKey.trim();
        const auth = relayAuth.trim();
        const headers: Record<string, string> = auth ? { Authorization: auth } : {};

        let mergedNote = '';
        const getRes = await api.Http['fetch'](endpoint, { method: 'GET', headers });
        const getBody = await readResponseText(getRes);
        if (getRes.status >= 200 && getRes.status < 300 && getBody.trim()) {
          const remoteSnap = await decryptSnapshot(JSON.parse(getBody), key);
          const res = await mergeLibrarySnapshot(api, remoteSnap);
          mergedNote = `Pulled (+${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favs) & `;
        }

        const localSnap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(localSnap, key);
        const putRes = await api.Http['fetch'](endpoint, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(envelope),
        });
        if (putRes.status < 200 || putRes.status >= 300) {
          throw new Error(`Upload returned HTTP ${putRes.status}`);
        }
        setStatus(`${mergedNote}Uploaded AES-256-GCM encrypted snapshot.`);
      } catch (err: any) {
        setStatus(`Relay sync failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };

    const card = {
      border: '1px solid rgba(255,255,255,0.12)',
      borderRadius: '12px',
      padding: '16px',
      background: 'rgba(255,255,255,0.03)',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      boxSizing: 'border-box',
    };
    const input = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '8px 10px',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.16)',
      background: 'rgba(0,0,0,0.25)',
      color: 'inherit',
      fontFamily: 'monospace',
      fontSize: '12px',
    };
    const btn = {
      padding: '8px 14px',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.18)',
      background: 'rgba(255,255,255,0.08)',
      color: 'inherit',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: 600,
    };

    return React.createElement(
      'div',
      { style: { maxWidth: '680px', width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', overflowWrap: 'anywhere' } },
      React.createElement('h1', { style: { fontSize: '22px', fontWeight: 700, margin: 0 } }, 'E2E Encrypted Sync'),
      React.createElement(
        'p',
        { style: { margin: 0, fontSize: '13px', opacity: 0.75 } },
        'End-to-end AES-256-GCM encrypted playlist & favorites sync. Zero open ports, zero telemetry.',
      ),
      React.createElement(
        'div',
        { style: card },
        React.createElement('strong', null, '1. Your 256-bit Sync Key (AES-256-GCM)'),
        React.createElement('input', {
          type: 'text',
          value: syncKey,
          onChange: (e: any) => void saveKey(e.target.value),
          placeholder: '256-bit base64url key',
          style: input,
        }),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          React.createElement('button', { type: 'button', style: btn, disabled: busy, onClick: handleCopyKey }, 'Copy Key'),
          React.createElement('button', { type: 'button', style: btn, disabled: busy, onClick: handleGenerateKey }, 'Generate New Key'),
        ),
      ),
      React.createElement(
        'div',
        { style: card },
        React.createElement('strong', null, '2. Encrypted Snapshot Sync (File or Copy/Paste)'),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          React.createElement('button', { type: 'button', style: btn, disabled: busy, onClick: handleExportFile }, 'Export Encrypted Snapshot'),
          React.createElement(
            'label',
            { style: { ...btn, display: 'inline-flex', alignItems: 'center' } },
            'Import File',
            React.createElement('input', { type: 'file', accept: '.json', disabled: busy, onChange: handleImportFile, style: { display: 'none' } }),
          ),
          React.createElement('button', { type: 'button', style: btn, disabled: busy || !snapshotJson.trim(), onClick: handleImportText }, 'Import Pasted JSON'),
        ),
        React.createElement('textarea', {
          rows: 4,
          value: snapshotJson,
          onChange: (e: any) => setSnapshotJson(e.target.value),
          placeholder: 'Exported encrypted JSON appears here (or paste ciphertext from another device to import)...',
          style: { ...input, resize: 'vertical' },
        }),
      ),
      React.createElement(
        'div',
        { style: card },
        React.createElement('strong', null, '3. Optional 2-Way HTTPS WebDAV / Relay Sync'),
        React.createElement('input', {
          type: 'url',
          value: relayUrl,
          onChange: (e: any) => setRelayUrl(e.target.value),
          placeholder: 'https://your-webdav-or-nextcloud.example/sonarium-sync.json',
          style: input,
        }),
        React.createElement('input', {
          type: 'password',
          value: relayAuth,
          onChange: (e: any) => setRelayAuth(e.target.value),
          placeholder: 'Optional Authorization header (Bearer ... or Basic ...)',
          style: input,
        }),
        React.createElement('button', { type: 'button', style: { ...btn, alignSelf: 'flex-start' }, disabled: busy, onClick: handleRelaySync }, 'Run 2-Way Encrypted HTTPS Sync'),
      ),
      status
        ? React.createElement(
            'div',
            { style: { padding: '10px 12px', borderRadius: '8px', background: 'rgba(125,227,255,0.12)', fontSize: '13px' } },
            status,
          )
        : null,
    );
  };
}

const plugin: NuclearPlugin = {
  async onLoad() {
    // Settings & widgets are registered on enable when the plugin API is active.
  },
  async onEnable(api: NuclearPluginAPI) {
    if (api?.Settings) {
      api.Settings.registerWidget('e2e-sync-actions', createSyncWidget(api));
      api.Settings.register([
        {
          id: 'syncKey',
          title: '256-bit Sync Key (AES-256-GCM)',
          description: 'Keep this secret and paste the same key on your other devices.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'text', placeholder: '256-bit base64url key' },
        },
        {
          id: 'relayUrl',
          title: 'HTTPS WebDAV / Relay URL (Optional)',
          description: 'Optional https:// file URL (Nextcloud, WebDAV, S3) that stores only ciphertext.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'text', placeholder: 'https://your-webdav.example/sonarium-sync.json' },
        },
        {
          id: 'relayAuth',
          title: 'Authorization Header (Optional)',
          description: 'Optional Authorization header (e.g. Bearer ... or Basic ...) for your HTTPS endpoint.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'password', placeholder: 'Bearer ... or Basic ...' },
        },
        {
          id: 'actions',
          title: 'E2E Encrypted Sync Actions',
          description: 'Export/import encrypted snapshots or run 2-way encrypted HTTPS sync.',
          category: 'plugins',
          kind: 'custom',
          widgetId: 'e2e-sync-actions',
        },
      ]);
      const existing = await api.Settings.get('syncKey');
      if (!existing) {
        await api.Settings.set('syncKey', generateSyncKey());
      }
    }
    if (api?.Views) {
      api.Views.register({
        id: 'e2e-sync',
        title: 'E2E Sync',
        icon: 'Shield',
        routes: [{ path: '/', component: createSyncWidget(api) }],
      });
    }
  },
  async onDisable(api: NuclearPluginAPI) {
    api?.Settings?.unregisterWidget('e2e-sync-actions');
    api?.Views?.unregister('e2e-sync');
  },
};

export default plugin;
