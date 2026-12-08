import React from 'react';
import type { NuclearPlugin, NuclearPluginAPI } from '@nuclearplayer/plugin-sdk';

const ENVELOPE_VERSION = 1;
const ALG = 'AES-256-GCM';

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const norm = str.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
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
    throw new Error('Sync key must be a 256-bit (32-byte) base64url key.');
  }
  return globalThis.crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptSnapshot(snapshot, base64UrlKey) {
  const key = await importAesKey(base64UrlKey);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  const ciphertext = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plaintext,
    ),
  );
  return {
    v: ENVELOPE_VERSION,
    alg: ALG,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(ciphertext),
    exportedAt: new Date().toISOString(),
  };
}

async function decryptSnapshot(envelope, base64UrlKey) {
  if (!envelope || envelope.v !== ENVELOPE_VERSION || envelope.alg !== ALG) {
    throw new Error('Unsupported or invalid encrypted sync envelope.');
  }
  const key = await importAesKey(base64UrlKey);
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ct,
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
    generatedAtIso: new Date().toISOString(),
    playlists,
    favorites: { tracks, albums, artists },
  };
}

async function mergeLibrarySnapshot(api, remote) {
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
        .map((i) => i.track)
        .filter((t) => {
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

function createSyncWidget(api) {
  return function E2eSyncView() {
    const [syncKey, setSyncKey] = React.useState('');
    const [relayUrl, setRelayUrl] = React.useState('');
    const [relayAuth, setRelayAuth] = React.useState('');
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

    const saveKey = async (val) => {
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
      try {
        await navigator.clipboard.writeText(syncKey);
        setStatus('Copied 256-bit sync key to clipboard.');
      } catch {
        setStatus('Select and copy the key from the input box.');
      }
    };

    const handleExportFile = async () => {
      setBusy(true);
      try {
        const key = syncKey.trim() || generateSyncKey();
        const snap = await buildLibrarySnapshot(api);
        const envelope = await encryptSnapshot(snap, key);
        const blob = new Blob([JSON.stringify(envelope, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sonarium-sync-${new Date().toISOString().slice(0, 10)}.sonarium-sync.json`;
        a.click();
        URL.revokeObjectURL(url);
        setStatus(
          `Exported encrypted snapshot (${snap.playlists.length} playlists, ${snap.favorites.tracks.length} fav tracks).`,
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
      file
        .text()
        .then(async (raw) => {
          const snap = await decryptSnapshot(JSON.parse(raw), syncKey.trim());
          const res = await mergeLibrarySnapshot(api, snap);
          setStatus(
            `Decrypted & merged: +${res.playlistsImported} playlists, +${res.tracksMerged} tracks, +${res.favoritesAdded} favorites.`,
          );
        })
        .catch((err) => {
          setStatus(`Import failed (wrong key or corrupt file): ${err?.message || String(err)}`);
        })
        .finally(() => {
          setBusy(false);
          ev.target.value = '';
        });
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
        const headers = auth ? { Authorization: auth } : {};

        let mergedNote = '';
        const getRes = await api.Http['fetch'](endpoint, { method: 'GET', headers });
        if (getRes.status >= 200 && getRes.status < 300 && getRes.body.trim()) {
          const remoteSnap = await decryptSnapshot(JSON.parse(getRes.body), key);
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
      } catch (err) {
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
    };
    const input = {
      width: '100%',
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
      { style: { maxWidth: '680px', margin: '0 auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' } },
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
          onChange: (e) => void saveKey(e.target.value),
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
        React.createElement('strong', null, '2. Encrypted File Sync (Syncthing / USB / Drive)'),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          React.createElement('button', { type: 'button', style: btn, disabled: busy, onClick: handleExportFile }, 'Export Encrypted Snapshot'),
          React.createElement(
            'label',
            { style: { ...btn, display: 'inline-flex', alignItems: 'center' } },
            'Import & Merge Encrypted Snapshot',
            React.createElement('input', { type: 'file', accept: '.json', disabled: busy, onChange: handleImportFile, style: { display: 'none' } }),
          ),
        ),
      ),
      React.createElement(
        'div',
        { style: card },
        React.createElement('strong', null, '3. Optional 2-Way HTTPS WebDAV / Relay Sync'),
        React.createElement('input', {
          type: 'url',
          value: relayUrl,
          onChange: (e) => setRelayUrl(e.target.value),
          placeholder: 'https://your-webdav-or-nextcloud.example/sonarium-sync.json',
          style: input,
        }),
        React.createElement('input', {
          type: 'password',
          value: relayAuth,
          onChange: (e) => setRelayAuth(e.target.value),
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
          widget: { type: 'input' },
        },
        {
          id: 'relayUrl',
          title: 'HTTPS WebDAV / Relay URL (Optional)',
          description: 'Optional https:// file URL (Nextcloud, WebDAV, S3) that stores only ciphertext.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'input' },
        },
        {
          id: 'relayAuth',
          title: 'Authorization Header (Optional)',
          description: 'Optional Authorization header (e.g. Bearer ... or Basic ...) for your HTTPS endpoint.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'input' },
        },
        {
          id: 'actions',
          title: 'E2E Encrypted Sync Actions',
          description: 'Export/import encrypted snapshots or run 2-way encrypted HTTPS sync.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'custom', widgetId: 'e2e-sync-actions' },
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
