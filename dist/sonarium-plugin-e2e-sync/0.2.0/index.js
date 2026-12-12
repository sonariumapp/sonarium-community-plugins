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
var SONARIUM_SYNC_KEY = "e2e_sync_envelope";
var MAX_SONARIUM_BODY_BYTES = 60 * 1024;
function isAllowedApiUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:") {
      return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]" || u.hostname === "::1";
    }
    return false;
  } catch {
    return false;
  }
}
function normalizeBaseUrl(raw) {
  return raw.trim().replace(/\/+$/, "");
}
function bytesToBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBytes(str) {
  const norm = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - norm.length % 4);
  const bin = atob(norm + pad);
  const out = new Uint8Array(bin.length);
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
async function importAesKey(base64UrlKey) {
  const raw = base64UrlToBytes(base64UrlKey);
  if (raw.length !== 32) {
    throw new Error("Sync key must be a 256-bit (32-byte) base64url key.");
  }
  return globalThis.crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function encryptSnapshot(snapshot, base64UrlKey) {
  const key = await importAesKey(base64UrlKey);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  const ciphertext = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      plaintext
    )
  );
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
  const key = await importAesKey(base64UrlKey);
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ct
  );
  return JSON.parse(new TextDecoder().decode(plainBuf));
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
function createSyncWidget(api) {
  return function E2eSyncView() {
    const [syncKey, setSyncKey] = import_react.default.useState("");
    const [relayUrl, setRelayUrl] = import_react.default.useState("");
    const [relayAuth, setRelayAuth] = import_react.default.useState("");
    const [sonariumUrl, setSonariumUrl] = import_react.default.useState("");
    const [sonariumToken, setSonariumToken] = import_react.default.useState("");
    const [pairingInput, setPairingInput] = import_react.default.useState("");
    const [generatedCode, setGeneratedCode] = import_react.default.useState("");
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
        setSonariumUrl(String(await api.Settings.get("sonariumApiUrl") || "http://localhost:8080"));
        setSonariumToken(String(await api.Settings.get("sonariumApiToken") || ""));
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
      try {
        await navigator.clipboard.writeText(syncKey);
        setStatus("Copied 256-bit sync key to clipboard.");
      } catch {
        setStatus("Select and copy the key from the input box.");
      }
    };
    const handleExportFile = async () => {
      setBusy(true);
      try {
        const key = syncKey.trim() || generateSyncKey();
        const snap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(snap, key);
        const blob = new Blob([JSON.stringify(envelope, null, 2)], {
          type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `sonarium-sync-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.sonarium-sync.json`;
        a.click();
        URL.revokeObjectURL(url);
        setStatus(
          `Exported encrypted snapshot (${snap.playlists.length} playlists, ${snap.favorites.tracks.length} fav tracks).`
        );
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
        if (getRes.status >= 200 && getRes.status < 300 && getRes.body.trim()) {
          const remoteSnap = await decryptSnapshot(JSON.parse(getRes.body), key);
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
    const handleSonariumRegister = async (code) => {
      const base = normalizeBaseUrl(sonariumUrl);
      if (!isAllowedApiUrl(base)) {
        setStatus("Enter an https:// Sonarium API URL (or http://localhost for local dev).");
        return;
      }
      setBusy(true);
      try {
        await api.Settings.set("sonariumApiUrl", base);
        const body = { name: "Sonarium E2E Sync Plugin", platform: "desktop" };
        if (code && code.trim()) {
          body.pairing_code = code.trim();
        }
        const res = await api.Http["fetch"](`${base}/v1/auth/device`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`Device registration returned HTTP ${res.status}`);
        }
        const data = JSON.parse(res.body);
        if (!data?.token) {
          throw new Error("Backend did not return a device token.");
        }
        setSonariumToken(data.token);
        await api.Settings.set("sonariumApiToken", data.token);
        setPairingInput("");
        setStatus(code ? "Paired device with Sonarium API." : "Created Sonarium API account & saved device token.");
      } catch (err) {
        setStatus(`Sonarium API auth failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };
    const handleSonariumPairingCode = async () => {
      const base = normalizeBaseUrl(sonariumUrl);
      const token = sonariumToken.trim();
      if (!isAllowedApiUrl(base) || !token) {
        setStatus("Pair or enter a Sonarium API URL and device token first.");
        return;
      }
      setBusy(true);
      try {
        const res = await api.Http["fetch"](`${base}/v1/auth/pairing-code`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: "{}"
        });
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`Pairing code request returned HTTP ${res.status}`);
        }
        const data = JSON.parse(res.body);
        setGeneratedCode(String(data?.code || ""));
        setStatus(`Generated 6-digit pairing code: ${data?.code || ""}`);
      } catch (err) {
        setStatus(`Pairing code failed: ${err?.message || String(err)}`);
      } finally {
        setBusy(false);
      }
    };
    const handleSonariumApiSync = async () => {
      const base = normalizeBaseUrl(sonariumUrl);
      const token = sonariumToken.trim();
      const key = syncKey.trim();
      if (!isAllowedApiUrl(base)) {
        setStatus("Enter an https:// Sonarium API URL (or http://localhost for local dev).");
        return;
      }
      if (!token) {
        setStatus("Create an account, pair with a 6-digit code, or paste a device token first.");
        return;
      }
      setBusy(true);
      try {
        await api.Settings.set("sonariumApiUrl", base);
        await api.Settings.set("sonariumApiToken", token);
        const headers = { Authorization: `Bearer ${token}` };
        for (let attempt = 0; attempt < 2; attempt++) {
          const getRes = await api.Http["fetch"](`${base}/v1/sync/settings`, {
            method: "GET",
            headers
          });
          if (getRes.status < 200 || getRes.status >= 300) {
            throw new Error(`GET /v1/sync/settings returned HTTP ${getRes.status}`);
          }
          const remote = JSON.parse(getRes.body);
          const remoteValues = remote?.values && typeof remote.values === "object" ? remote.values : {};
          let mergedNote = "";
          if (remoteValues[SONARIUM_SYNC_KEY]) {
            const remoteSnap = await decryptSnapshot(remoteValues[SONARIUM_SYNC_KEY], key);
            const res = await mergeLibrarySnapshot(api, remoteSnap);
            mergedNote = `Pulled (+${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favs) & `;
          }
          const localSnap = await buildLibrarySnapshot(api);
          const envelope = await encryptSnapshot(localSnap, key);
          const payload = JSON.stringify({
            base_revision: typeof remote?.revision === "number" ? remote.revision : void 0,
            values: { ...remoteValues, [SONARIUM_SYNC_KEY]: envelope }
          });
          const payloadBytes = new TextEncoder().encode(payload).length;
          if (payloadBytes > MAX_SONARIUM_BODY_BYTES) {
            throw new Error(
              `Encrypted snapshot is ${Math.ceil(payloadBytes / 1024)} KiB, which exceeds the 64 KiB Sonarium API body limit. Use WebDAV or file export for large libraries.`
            );
          }
          const putRes = await api.Http["fetch"](`${base}/v1/sync/settings`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: payload
          });
          if (putRes.status === 409 && attempt === 0) {
            continue;
          }
          if (putRes.status < 200 || putRes.status >= 300) {
            throw new Error(`PUT /v1/sync/settings returned HTTP ${putRes.status}`);
          }
          setStatus(`${mergedNote}Uploaded AES-256-GCM ciphertext to Sonarium API.`);
          return;
        }
      } catch (err) {
        setStatus(`Sonarium API sync failed: ${err?.message || String(err)}`);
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
      gap: "10px"
    };
    const input = {
      width: "100%",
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
      { style: { maxWidth: "680px", margin: "0 auto", padding: "24px", display: "flex", flexDirection: "column", gap: "16px" } },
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
        import_react.default.createElement("strong", null, "2. Encrypted File Sync (Syncthing / USB / Drive)"),
        import_react.default.createElement(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleExportFile }, "Export Encrypted Snapshot"),
          import_react.default.createElement(
            "label",
            { style: { ...btn, display: "inline-flex", alignItems: "center" } },
            "Import & Merge Encrypted Snapshot",
            import_react.default.createElement("input", { type: "file", accept: ".json", disabled: busy, onChange: handleImportFile, style: { display: "none" } })
          )
        )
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
      import_react.default.createElement(
        "div",
        { style: card },
        import_react.default.createElement("strong", null, "4. Sonarium API Backend (Zero-Knowledge E2E Sync)"),
        import_react.default.createElement("input", {
          type: "url",
          value: sonariumUrl,
          onChange: (e) => setSonariumUrl(e.target.value),
          placeholder: "https://your-sonarium-api.example (or http://localhost:8080)",
          style: input
        }),
        import_react.default.createElement("input", {
          type: "password",
          value: sonariumToken,
          onChange: (e) => setSonariumToken(e.target.value),
          placeholder: "Device bearer token (auto-filled when you create/pair below)",
          style: input
        }),
        !sonariumToken.trim() ? import_react.default.createElement(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" } },
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: () => void handleSonariumRegister("") }, "Create Account"),
          import_react.default.createElement("input", {
            type: "text",
            inputMode: "numeric",
            maxLength: 6,
            value: pairingInput,
            onChange: (e) => setPairingInput(e.target.value),
            placeholder: "6-digit code",
            style: { ...input, width: "130px" }
          }),
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy || pairingInput.trim().length !== 6, onClick: () => void handleSonariumRegister(pairingInput) }, "Pair Device")
        ) : import_react.default.createElement(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap" } },
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleSonariumApiSync }, "Run 2-Way Encrypted Sonarium API Sync"),
          import_react.default.createElement("button", { type: "button", style: btn, disabled: busy, onClick: handleSonariumPairingCode }, "Generate Pairing Code")
        ),
        generatedCode ? import_react.default.createElement(
          "div",
          { style: { fontSize: "12px", fontFamily: "monospace" } },
          `Pairing code: ${generatedCode}`
        ) : null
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
          widget: { type: "input" }
        },
        {
          id: "relayUrl",
          title: "HTTPS WebDAV / Relay URL (Optional)",
          description: "Optional https:// file URL (Nextcloud, WebDAV, S3) that stores only ciphertext.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "input" }
        },
        {
          id: "relayAuth",
          title: "Authorization Header (Optional)",
          description: "Optional Authorization header (e.g. Bearer ... or Basic ...) for your HTTPS endpoint.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "input" }
        },
        {
          id: "sonariumApiUrl",
          title: "Sonarium API Backend URL (Optional)",
          description: "Base URL of your Sonarium API backend (https:// or http://localhost:8080). Stores only AES-256-GCM ciphertext.",
          category: "plugins",
          kind: "string",
          default: "http://localhost:8080",
          widget: { type: "input" }
        },
        {
          id: "sonariumApiToken",
          title: "Sonarium API Device Token (Optional)",
          description: "Bearer device token for your Sonarium API backend.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "input" }
        },
        {
          id: "actions",
          title: "E2E Encrypted Sync Actions",
          description: "Export/import encrypted snapshots or run 2-way encrypted HTTPS sync.",
          category: "plugins",
          kind: "string",
          default: "",
          widget: { type: "custom", widgetId: "e2e-sync-actions" }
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
