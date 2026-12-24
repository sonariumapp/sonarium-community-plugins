"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// submissions/sonarium-plugin-e2e-sync/index.ts
var index_exports = {};
__export(index_exports, {
  default: () => index_default
});
module.exports = __toCommonJS(index_exports);
var import_react = __toESM(require("react"), 1);
var ENVELOPE_VERSION = 1;
var ALG = "AES-256-GCM";
function bytesToBase64Url(bytes) {
  const chunks = [];
  const step = 16384;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    let bin = "";
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]);
    }
    chunks.push(bin);
  }
  return btoa(chunks.join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBytes(str) {
  const norm = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - norm.length % 4);
  const bin = atob(norm + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
function generateSyncKey() {
  const raw = new Uint8Array(32);
  globalThis.crypto.getRandomValues(raw);
  return bytesToBase64Url(raw);
}
var AES_SBOX = new Uint8Array([
  99,
  124,
  119,
  123,
  242,
  107,
  111,
  197,
  48,
  1,
  103,
  43,
  254,
  215,
  171,
  118,
  202,
  130,
  201,
  125,
  250,
  89,
  71,
  240,
  173,
  212,
  162,
  175,
  156,
  164,
  114,
  192,
  183,
  253,
  147,
  38,
  54,
  63,
  247,
  204,
  52,
  165,
  229,
  241,
  113,
  216,
  49,
  21,
  4,
  199,
  35,
  195,
  24,
  150,
  5,
  154,
  7,
  18,
  128,
  226,
  235,
  39,
  178,
  117,
  9,
  131,
  44,
  26,
  27,
  110,
  90,
  160,
  82,
  59,
  214,
  179,
  41,
  227,
  47,
  132,
  83,
  209,
  0,
  237,
  32,
  252,
  177,
  91,
  106,
  203,
  190,
  57,
  74,
  76,
  88,
  207,
  208,
  239,
  170,
  251,
  67,
  77,
  51,
  133,
  69,
  249,
  2,
  127,
  80,
  60,
  159,
  168,
  81,
  163,
  64,
  143,
  146,
  157,
  56,
  245,
  188,
  182,
  218,
  33,
  16,
  255,
  243,
  210,
  205,
  12,
  19,
  236,
  95,
  151,
  68,
  23,
  196,
  167,
  126,
  61,
  100,
  93,
  25,
  115,
  96,
  129,
  79,
  220,
  34,
  42,
  144,
  136,
  70,
  238,
  184,
  20,
  222,
  94,
  11,
  219,
  224,
  50,
  58,
  10,
  73,
  6,
  36,
  92,
  194,
  211,
  172,
  98,
  145,
  149,
  228,
  121,
  231,
  200,
  55,
  109,
  141,
  213,
  78,
  169,
  108,
  86,
  244,
  234,
  101,
  122,
  174,
  8,
  186,
  120,
  37,
  46,
  28,
  166,
  180,
  198,
  232,
  221,
  116,
  31,
  75,
  189,
  139,
  138,
  112,
  62,
  181,
  102,
  72,
  3,
  246,
  14,
  97,
  53,
  87,
  185,
  134,
  193,
  29,
  158,
  225,
  248,
  152,
  17,
  105,
  217,
  142,
  148,
  155,
  30,
  135,
  233,
  206,
  85,
  40,
  223,
  140,
  161,
  137,
  13,
  191,
  230,
  66,
  104,
  65,
  153,
  45,
  15,
  176,
  84,
  187,
  22
]);
var AES_RCON = [0, 1, 2, 4, 8, 16, 32, 64];
function xtime(b) {
  return (b << 1 ^ (b & 128 ? 27 : 0)) & 255;
}
function expandAes256Key(key) {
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
function aes256EncryptBlock(rk, input, out) {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    s[i] = input[i] ^ rk[i];
  }
  for (let round = 1; round <= 14; round++) {
    for (let i = 0; i < 16; i++) {
      s[i] = AES_SBOX[s[i]];
    }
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
function readBe32(buf, off) {
  return (buf[off] << 24 | buf[off + 1] << 16 | buf[off + 2] << 8 | buf[off + 3]) >>> 0;
}
function writeBe32(buf, off, val) {
  buf[off] = val >>> 24 & 255;
  buf[off + 1] = val >>> 16 & 255;
  buf[off + 2] = val >>> 8 & 255;
  buf[off + 3] = val & 255;
}
function gfMul(x, y) {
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
      if (word >>> bit & 1) {
        z0 = (z0 ^ v0) >>> 0;
        z1 = (z1 ^ v1) >>> 0;
        z2 = (z2 ^ v2) >>> 0;
        z3 = (z3 ^ v3) >>> 0;
      }
      const lsb = v3 & 1;
      v3 = (v3 >>> 1 | v2 << 31) >>> 0;
      v2 = (v2 >>> 1 | v1 << 31) >>> 0;
      v1 = (v1 >>> 1 | v0 << 31) >>> 0;
      v0 = v0 >>> 1;
      if (lsb) {
        v0 = (v0 ^ 3774873600) >>> 0;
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
function ghash(h, ciphertext) {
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
  writeBe32(lenBlock, 8, Math.floor(ctBits / 4294967296) >>> 0);
  writeBe32(lenBlock, 12, ctBits >>> 0);
  for (let i = 0; i < 16; i++) {
    y[i] ^= lenBlock[i];
  }
  return gfMul(y, h);
}
function gctr(rk, iv, input) {
  const out = new Uint8Array(input.length);
  const cb = new Uint8Array(16);
  cb.set(iv, 0);
  let counter = 2;
  const ks = new Uint8Array(16);
  for (let off = 0; off < input.length; off += 16) {
    writeBe32(cb, 12, counter);
    counter = counter + 1 >>> 0;
    aes256EncryptBlock(rk, cb, ks);
    const len = Math.min(16, input.length - off);
    for (let i = 0; i < len; i++) {
      out[off + i] = input[off + i] ^ ks[i];
    }
  }
  return out;
}
function aes256GcmEncryptJs(key, iv, plaintext) {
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
function aes256GcmDecryptJs(key, iv, data) {
  if (data.length < 16) {
    throw new Error("Encrypted payload is truncated.");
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
    throw new Error("Authentication tag mismatch (wrong key or tampered data).");
  }
  return gctr(rk, iv, ciphertext);
}
function decodeSyncKey(base64UrlKey) {
  const raw = base64UrlToBytes(base64UrlKey);
  if (raw.length !== 32) {
    throw new Error("Sync key must be a 256-bit (32-byte) base64url key.");
  }
  return raw;
}
function getSubtleCrypto() {
  const c = globalThis.crypto;
  return c && c.subtle && typeof c.subtle.importKey === "function" ? c.subtle : null;
}
async function encryptSnapshot(snapshot, base64UrlKey) {
  const rawKey = decodeSyncKey(base64UrlKey);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  const subtle = getSubtleCrypto();
  let ciphertext;
  if (subtle) {
    const key = await subtle.importKey("raw", rawKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    ciphertext = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  } else {
    ciphertext = aes256GcmEncryptJs(rawKey, iv, plaintext);
  }
  return {
    v: ENVELOPE_VERSION,
    alg: ALG,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(ciphertext),
    exportedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function decryptSnapshot(envelope, base64UrlKey) {
  if (!envelope || envelope.v !== ENVELOPE_VERSION || envelope.alg !== ALG) {
    throw new Error("Unsupported or invalid encrypted sync envelope.");
  }
  if (typeof envelope.iv !== "string" || typeof envelope.ct !== "string") {
    throw new Error("Encrypted sync envelope is missing iv or ct.");
  }
  const rawKey = decodeSyncKey(base64UrlKey);
  const iv = base64UrlToBytes(envelope.iv);
  if (iv.length !== 12) {
    throw new Error("Invalid AES-256-GCM IV length.");
  }
  const ct = base64UrlToBytes(envelope.ct);
  const subtle = getSubtleCrypto();
  let plainBytes;
  if (subtle) {
    const key = await subtle.importKey("raw", rawKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    plainBytes = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv }, key, ct));
  } else {
    plainBytes = aes256GcmDecryptJs(rawKey, iv, ct);
  }
  return JSON.parse(new TextDecoder().decode(plainBytes));
}
async function buildLibrarySnapshot(api) {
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
    generatedAtIso: (/* @__PURE__ */ new Date()).toISOString(),
    playlists,
    favorites: { tracks, albums, artists }
  };
}
async function mergeLibrarySnapshot(api, remote) {
  if (!remote || typeof remote !== "object") {
    throw new Error("Invalid decrypted snapshot.");
  }
  const existingIndex = await api.Playlists.getIndex();
  const existingByName = new Map(
    existingIndex.map((e) => [e.name.trim().toLowerCase(), e.id])
  );
  let playlistsImported = 0;
  let tracksMerged = 0;
  for (const pl of remote.playlists || []) {
    if (!pl || typeof pl.name !== "string") {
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
          (i) => `${(i.track?.title || "").toLowerCase()}::${(i.track?.artists?.[0]?.name || "").toLowerCase()}`
        )
      );
      const missing = pl.items.map((i) => i.track).filter((t) => {
        if (!t?.title) return false;
        const k = `${t.title.toLowerCase()}::${(t.artists?.[0]?.name || "").toLowerCase()}`;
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
    if (entry?.ref && !await api.Favorites.isTrackFavorite(entry.ref.source)) {
      await api.Favorites.addTrack(entry.ref);
      favoritesAdded++;
    }
  }
  for (const entry of remote.favorites?.albums || []) {
    if (entry?.ref && !await api.Favorites.isAlbumFavorite(entry.ref.source)) {
      await api.Favorites.addAlbum(entry.ref);
      favoritesAdded++;
    }
  }
  for (const entry of remote.favorites?.artists || []) {
    if (entry?.ref && !await api.Favorites.isArtistFavorite(entry.ref.source)) {
      await api.Favorites.addArtist(entry.ref);
      favoritesAdded++;
    }
  }
  return { playlistsImported, tracksMerged, favoritesAdded };
}
async function readResponseText(res) {
  if (res && typeof res.text === "function") {
    return await res.text();
  }
  const body = res?.body;
  return typeof body === "string" ? body : "";
}
function tryTriggerFileDownload(jsonText, filename) {
  if (typeof navigator !== "undefined" && navigator.userAgent === "sonarium-plugin") {
    return false;
  }
  try {
    if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return false;
    }
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
async function tryWriteClipboard(text) {
  try {
    const clip = typeof navigator !== "undefined" ? navigator.clipboard : void 0;
    if (clip && typeof clip.writeText === "function") {
      await clip.writeText(text);
      return true;
    }
  } catch {
  }
  return false;
}
function createSyncWidget(api) {
  return function E2eSyncView() {
    const [syncKey, setSyncKey] = import_react.default.useState("");
    const [relayUrl, setRelayUrl] = import_react.default.useState("");
    const [relayAuth, setRelayAuth] = import_react.default.useState("");
    const [snapshotJson, setSnapshotJson] = import_react.default.useState("");
    const [status, setStatus] = import_react.default.useState("");
    const [busy, setBusy] = import_react.default.useState(false);
    import_react.default.useEffect(() => {
      (async () => {
        let key = await api.Settings.get("syncKey");
        if (!key || typeof key !== "string" || !key.trim()) {
          key = generateSyncKey();
          await api.Settings.set("syncKey", key);
        }
        setSyncKey(key.trim());
        setRelayUrl(String(await api.Settings.get("relayUrl") || ""));
        setRelayAuth(String(await api.Settings.get("relayAuth") || ""));
      })().catch(() => {
      });
    }, []);
    const saveKey = async (val) => {
      setSyncKey(val);
      await api.Settings.set("syncKey", val.trim());
    };
    const handleGenerateKey = async () => {
      const next = generateSyncKey();
      setSyncKey(next);
      await api.Settings.set("syncKey", next);
      setStatus("Generated new 256-bit AES-256-GCM sync key.");
    };
    const handleCopyKey = async () => {
      if (await tryWriteClipboard(syncKey)) {
        setStatus("Copied 256-bit sync key to clipboard.");
      } else {
        setStatus("Select and copy the key from the input box.");
      }
    };
    const handleExportFile = async () => {
      setBusy(true);
      try {
        let key = syncKey.trim();
        if (!key) {
          key = generateSyncKey();
          setSyncKey(key);
          await api.Settings.set("syncKey", key);
        }
        const snap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(snap, key);
        const serialized = JSON.stringify(envelope, null, 2);
        setSnapshotJson(serialized);
        const filename = `sonarium-sync-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.sonarium-sync.json`;
        const downloaded = tryTriggerFileDownload(serialized, filename);
        const summary = `${snap.playlists.length} playlists, ${snap.favorites.tracks.length} fav tracks`;
        if (downloaded) {
          setStatus(`Exported encrypted snapshot (${summary}).`);
        } else if (await tryWriteClipboard(serialized)) {
          setStatus(`Encrypted snapshot copied to clipboard and shown below (${summary}).`);
        } else {
          setStatus(`Encrypted snapshot ready below (${summary}) \u2014 select and copy the JSON.`);
        }
      } catch (err) {
        setStatus(`Export failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };
    const handleImportFile = (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      setBusy(true);
      file.text().then(async (raw) => {
        const snap = await decryptSnapshot(JSON.parse(raw), syncKey.trim());
        const res = await mergeLibrarySnapshot(api, snap);
        setStatus(
          `Decrypted & merged: +${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favorites.`
        );
      }).catch((err) => {
        setStatus(`Import failed (wrong key or corrupt file): ${err?.message || String(err)}`);
      }).finally(() => {
        setBusy(false);
        ev.target.value = "";
      });
    };
    const handleImportText = async () => {
      const raw = snapshotJson.trim();
      if (!raw) {
        setStatus("Paste an encrypted snapshot JSON payload into the box first.");
        return;
      }
      setBusy(true);
      try {
        const snap = await decryptSnapshot(JSON.parse(raw), syncKey.trim());
        const res = await mergeLibrarySnapshot(api, snap);
        setStatus(
          `Decrypted & merged: +${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favorites.`
        );
      } catch (err) {
        setStatus(`Import failed (wrong key or corrupt JSON): ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };
    const handleRelaySync = async () => {
      const endpoint = relayUrl.trim();
      if (!endpoint.startsWith("https://")) {
        setStatus("Enter an https:// WebDAV or relay URL first.");
        return;
      }
      setBusy(true);
      try {
        await api.Settings.set("relayUrl", endpoint);
        await api.Settings.set("relayAuth", relayAuth.trim());
        const key = syncKey.trim();
        const auth = relayAuth.trim();
        const headers = auth ? { Authorization: auth } : {};
        let mergedNote = "";
        const getRes = await api.Http["fetch"](endpoint, { method: "GET", headers });
        const getBody = await readResponseText(getRes);
        if (getRes.status >= 200 && getRes.status < 300 && getBody.trim()) {
          const remoteSnap = await decryptSnapshot(JSON.parse(getBody), key);
          const res = await mergeLibrarySnapshot(api, remoteSnap);
          mergedNote = `Pulled (+${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favs) & `;
        }
        const localSnap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(localSnap, key);
        const putRes = await api.Http["fetch"](endpoint, {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(envelope)
        });
        if (putRes.status < 200 || putRes.status >= 300) {
          throw new Error(`Upload returned HTTP ${putRes.status}`);
        }
        setStatus(`${mergedNote}Uploaded AES-256-GCM encrypted snapshot.`);
      } catch (err) {
        setStatus(`Relay sync failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };
    const card = {
      border: "1px solid rgba(255,255,255,0.12)",
      borderRadius: "12px",
      padding: "16px",
      background: "rgba(255,255,255,0.03)",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      boxSizing: "border-box"
    };
    const input = {
      width: "100%",
      boxSizing: "border-box",
      padding: "8px 10px",
      borderRadius: "8px",
      border: "1px solid rgba(255,255,255,0.16)",
      background: "rgba(0,0,0,0.25)",
      color: "inherit",
      fontFamily: "monospace",
      fontSize: "12px"
    };
    const btn = {
      padding: "8px 14px",
      borderRadius: "8px",
      border: "1px solid rgba(255,255,255,0.18)",
      background: "rgba(255,255,255,0.08)",
      color: "inherit",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 600
    };
    return import_react.default.createElement(
      "div",
      { style: { maxWidth: "680px", width: "100%", boxSizing: "border-box", margin: "0 auto", padding: "16px", display: "flex", flexDirection: "column", gap: "16px", overflowWrap: "anywhere" } },
      import_react.default.createElement("h1", { style: { fontSize: "22px", fontWeight: 700, margin: 0 } }, "E2E Encrypted Sync"),
      import_react.default.createElement(
        "p",
        { style: { margin: 0, fontSize: "13px", opacity: 0.75 } },
        "End-to-end AES-256-GCM encrypted playlist & favorites sync. Zero open ports, zero telemetry."
      ),
      import_react.default.createElement(
        "div",
        { style: card },
        import_react.default.createElement("strong", null, "1. Your 256-bit Sync Key (AES-256-GCM)"),
        import_react.default.createElement("input", {
          type: "text",
          value: syncKey,
          onChange: (e) => void saveKey(e.target.value),
          placeholder: "256-bit base64url key",
          style: input
        }),
        import_react.default.createElement(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleCopyKey }, "Copy Key"),
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleGenerateKey }, "Generate New Key")
        )
      ),
      import_react.default.createElement(
        "div",
        { style: card },
        import_react.default.createElement("strong", null, "2. Encrypted Snapshot Sync (File or Copy/Paste)"),
        import_react.default.createElement(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleExportFile }, "Export Encrypted Snapshot"),
          import_react.default.createElement(
            "label",
            { style: { ...btn, display: "inline-flex", alignItems: "center" } },
            "Import File",
            import_react.default.createElement("input", { type: "file", accept: ".json", disabled: busy, onChange: handleImportFile, style: { display: "none" } })
          ),
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy || !snapshotJson.trim(), onClick: handleImportText }, "Import Pasted JSON")
        ),
        import_react.default.createElement("textarea", {
          rows: 4,
          value: snapshotJson,
          onChange: (e) => setSnapshotJson(e.target.value),
          placeholder: "Exported encrypted JSON appears here (or paste ciphertext from another device to import)...",
          style: { ...input, resize: "vertical" }
        })
      ),
      import_react.default.createElement(
        "div",
        { style: card },
        import_react.default.createElement("strong", null, "3. Optional 2-Way HTTPS WebDAV / Relay Sync"),
        import_react.default.createElement("input", {
          type: "url",
          value: relayUrl,
          onChange: (e) => setRelayUrl(e.target.value),
          placeholder: "https://your-webdav-or-nextcloud.example/sonarium-sync.json",
          style: input
        }),
        import_react.default.createElement("input", {
          type: "password",
          value: relayAuth,
          onChange: (e) => setRelayAuth(e.target.value),
          placeholder: "Optional Authorization header (Bearer ... or Basic ...)",
          style: input
        }),
        import_react.default.createElement("button", { type: "button", style: { ...btn, alignSelf: "flex-start" }, disabled: busy, onClick: handleRelaySync }, "Run 2-Way Encrypted HTTPS Sync")
      ),
      status ? import_react.default.createElement(
        "div",
        { style: { padding: "10px 12px", borderRadius: "8px", background: "rgba(125,227,255,0.12)", fontSize: "13px" } },
        status
      ) : null
    );
  };
}
var plugin = {
  async onLoad() {
  },
  async onEnable(api) {
    if (api?.Settings) {
      api.Settings.registerWidget("e2e-sync-actions", createSyncWidget(api));
      api.Settings.register([
        {
          id: "syncKey",
          title: "256-bit Sync Key (AES-256-GCM)",
          description: "Keep this secret and paste the same key on your other devices.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "text", placeholder: "256-bit base64url key" }
        },
        {
          id: "relayUrl",
          title: "HTTPS WebDAV / Relay URL (Optional)",
          description: "Optional https:// file URL (Nextcloud, WebDAV, S3) that stores only ciphertext.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "text", placeholder: "https://your-webdav.example/sonarium-sync.json" }
        },
        {
          id: "relayAuth",
          title: "Authorization Header (Optional)",
          description: "Optional Authorization header (e.g. Bearer ... or Basic ...) for your HTTPS endpoint.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "password", placeholder: "Bearer ... or Basic ..." }
        },
        {
          id: "actions",
          title: "E2E Encrypted Sync Actions",
          description: "Export/import encrypted snapshots or run 2-way encrypted HTTPS sync.",
          category: "plugins",
          kind: "custom",
          widgetId: "e2e-sync-actions"
        }
      ]);
      const existing = await api.Settings.get("syncKey");
      if (!existing) {
        await api.Settings.set("syncKey", generateSyncKey());
      }
    }
    if (api?.Views) {
      api.Views.register({
        id: "e2e-sync",
        title: "E2E Sync",
        icon: "Shield",
        routes: [{ path: "/", component: createSyncWidget(api) }]
      });
    }
  },
  async onDisable(api) {
    api?.Settings?.unregisterWidget("e2e-sync-actions");
    api?.Views?.unregister("e2e-sync");
  }
};
var index_default = plugin;
