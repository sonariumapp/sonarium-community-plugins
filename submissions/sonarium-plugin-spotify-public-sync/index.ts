import React from 'react';
import type { NuclearPlugin, NuclearPluginAPI } from '@nuclearplayer/plugin-sdk';

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const PATHFINDER_V2_URL = 'https://api-partner.spotify.com/pathfinder/v2/query';
const PATHFINDER_HASHES = [
  'c56c706a062f82052d87fdaeeb300a258d2d54153222ef360682a0ee625284d9',
  '9c53fb83f35c6a177be88bf1b67cb080b853e86b576ed174216faa8f9164fc8f',
];

async function readResponseText(res: unknown): Promise<string> {
  if (res && typeof (res as Response).text === 'function') {
    return await (res as Response).text();
  }
  const body = (res as { body?: unknown })?.body;
  return typeof body === 'string' ? body : '';
}

function extractPlaylistId(input: string) {
  const m = input.trim().match(/open\.spotify\.com\/playlist\/([a-zA-Z0-9]+)/i);
  if (m && m[1]) return m[1];
  const u = input.trim().match(/spotify:playlist:([a-zA-Z0-9]+)/i);
  return u && u[1] ? u[1] : null;
}

function extractUserId(input: string) {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/open\.spotify\.com\/user\/([a-zA-Z0-9._-]+)/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  const uriMatch = trimmed.match(/spotify:user:([a-zA-Z0-9._-]+)/i);
  if (uriMatch && uriMatch[1]) return uriMatch[1];
  const bare = trimmed.replace(/^@+/, '');
  if (/^[a-zA-Z0-9._-]{2,}$/.test(bare)) return bare;
  return null;
}

async function fetchText(api: NuclearPluginAPI, url: string) {
  const res = await api.Http['fetch'](url, {
    method: 'GET',
    headers: {
      'User-Agent': MOBILE_UA,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (res.status < 200 || res.status >= 400) {
    const err = new Error(`HTTP ${res.status} for ${url}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return await readResponseText(res);
}

function parseEmbedData(html: string) {
  const m = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m || !m[1]) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

async function fetchPathfinderTracks(api: NuclearPluginAPI, playlistId: string, accessToken: string | undefined, fallbackCover: string | undefined) {
  if (!accessToken) return null;
  const collected: any[] = [];
  let workingHash: string | null = null;
  let totalCount = 0;
  let offset = 0;

  for (const hash of PATHFINDER_HASHES) {
    try {
      const res = await api.Http['fetch'](PATHFINDER_V2_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'User-Agent': MOBILE_UA,
        },
        body: JSON.stringify({
          operationName: 'fetchPlaylistContents',
          variables: { uri: `spotify:playlist:${playlistId}`, offset: 0, limit: 100 },
          extensions: { persistedQuery: { version: 1, sha256Hash: hash } },
        }),
      });
      if (res.status < 200 || res.status >= 300) continue;
      const parsed = JSON.parse(await readResponseText(res));
      const content = parsed?.data?.playlistV2?.content;
      if (!content || !Array.isArray(content.items)) continue;
      workingHash = hash;
      totalCount = typeof content.totalCount === 'number' ? content.totalCount : content.items.length;
      for (const item of content.items) {
        const d = item?.itemV2?.data;
        if (!d?.name) { offset++; continue; }
        const artists = (d.artists?.items || [])
          .map((a: any, idx: number) => ({
            name: (a?.profile?.name || '').trim(),
            roles: [],
            source: { provider: 'spotify-sync', id: a?.uri || `${playlistId}:a:${offset}:${idx}` },
          }))
          .filter((a: any) => a.name);
        collected.push({
          title: d.name,
          artists: artists.length ? artists : [{ name: 'Unknown Artist', roles: [], source: { provider: 'spotify-sync', id: `${playlistId}:a:${offset}:0` } }],
          album: d.albumOfTrack?.name
            ? { title: d.albumOfTrack.name, source: { provider: 'spotify-sync', id: d.albumOfTrack.uri || `${playlistId}:al:${offset}` } }
            : undefined,
          durationMs: typeof d.trackDuration?.totalMilliseconds === 'number' ? d.trackDuration.totalMilliseconds : undefined,
          artwork: fallbackCover ? { items: [{ url: fallbackCover, purpose: 'thumbnail' }] } : undefined,
          source: { provider: 'spotify-sync', id: d.uri || `spotify:playlist:${playlistId}:t:${offset}` },
        });
        offset++;
      }
      break;
    } catch {
      // try next persisted hash
    }
  }

  if (!workingHash) return null;

  while (offset < totalCount && offset < 2000) {
    try {
      const res = await api.Http['fetch'](PATHFINDER_V2_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'User-Agent': MOBILE_UA,
        },
        body: JSON.stringify({
          operationName: 'fetchPlaylistContents',
          variables: { uri: `spotify:playlist:${playlistId}`, offset, limit: 100 },
          extensions: { persistedQuery: { version: 1, sha256Hash: workingHash } },
        }),
      });
      if (res.status < 200 || res.status >= 300) break;
      const items = JSON.parse(await readResponseText(res))?.data?.playlistV2?.content?.items;
      if (!Array.isArray(items) || items.length === 0) break;
      for (const item of items) {
        const d = item?.itemV2?.data;
        if (!d?.name) { offset++; continue; }
        const artists = (d.artists?.items || [])
          .map((a: any, idx: number) => ({
            name: (a?.profile?.name || '').trim(),
            roles: [],
            source: { provider: 'spotify-sync', id: a?.uri || `${playlistId}:a:${offset}:${idx}` },
          }))
          .filter((a: any) => a.name);
        collected.push({
          title: d.name,
          artists: artists.length ? artists : [{ name: 'Unknown Artist', roles: [], source: { provider: 'spotify-sync', id: `${playlistId}:a:${offset}:0` } }],
          album: d.albumOfTrack?.name
            ? { title: d.albumOfTrack.name, source: { provider: 'spotify-sync', id: d.albumOfTrack.uri || `${playlistId}:al:${offset}` } }
            : undefined,
          durationMs: typeof d.trackDuration?.totalMilliseconds === 'number' ? d.trackDuration.totalMilliseconds : undefined,
          artwork: fallbackCover ? { items: [{ url: fallbackCover, purpose: 'thumbnail' }] } : undefined,
          source: { provider: 'spotify-sync', id: d.uri || `spotify:playlist:${playlistId}:t:${offset}` },
        });
        offset++;
      }
    } catch {
      break;
    }
  }
  return collected;
}

async function fetchPublicPlaylist(api: NuclearPluginAPI, playlistId: string) {
  const html = await fetchText(api, `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`);
  const nextData = parseEmbedData(html);
  const state = nextData?.props?.pageProps?.state;
  const entity = state?.data?.entity;
  if (!entity?.name) {
    throw new Error(`Could not read public playlist ${playlistId}`);
  }
  const coverUrl = entity.coverArt?.sources?.[0]?.url || entity.visualIdentity?.image?.[0]?.url;
  const token = state?.settings?.session?.accessToken;

  let tracks = await fetchPathfinderTracks(api, playlistId, token, coverUrl);
  if (!tracks || tracks.length === 0) {
    tracks = (entity.trackList || []).map((t: any, idx: number) => ({
      title: t.title || 'Unknown Track',
      artists: (t.subtitle || 'Unknown Artist')
        .split(/,\s*/)
        .filter(Boolean)
        .map((name: string, aIdx: number) => ({
          name,
          roles: [],
          source: { provider: 'spotify-sync', id: `${playlistId}:e:${idx}:${aIdx}` },
        })),
      durationMs: typeof t.duration === 'number' ? t.duration : undefined,
      artwork: coverUrl ? { items: [{ url: coverUrl, purpose: 'thumbnail' }] } : undefined,
      source: { provider: 'spotify-sync', id: t.uri || `spotify:embed:${playlistId}:${idx}` },
    }));
  }

  return { name: entity.name as string, tracks: tracks ?? [] };
}

async function syncSpotifyInput(api: NuclearPluginAPI, rawInput: string) {
  const playlistIds: string[] = [];
  const singlePl = extractPlaylistId(rawInput);
  if (singlePl) {
    playlistIds.push(singlePl);
  } else {
    const userId = extractUserId(rawInput);
    if (!userId) {
      throw new Error('Enter a public Spotify username, profile URL, or playlist URL.');
    }
    let profileHtml;
    try {
      profileHtml = await fetchText(api, `https://open.spotify.com/user/${encodeURIComponent(userId)}`);
    } catch (err) {
      if ((err as { status?: number })?.status === 404) {
        throw new Error(`Spotify user "${userId}" was not found (HTTP 404). Double-check the profile URL or username.`);
      }
      throw err;
    }
    const matches = profileHtml.matchAll(/\/playlist\/([a-zA-Z0-9]{16,32})/g);
    const seen = new Set();
    for (const m of matches) {
      if (m[1] && !seen.has(m[1])) {
        seen.add(m[1]);
        playlistIds.push(m[1]);
      }
    }
    if (playlistIds.length === 0) {
      throw new Error('No public playlists found on that Spotify profile.');
    }
  }

  const existingIndex = await api.Playlists.getIndex();
  const byName = new Map(existingIndex.map((e) => [e.name.trim().toLowerCase(), e.id]));

  let syncedPlaylists = 0;
  let addedTracks = 0;
  for (const spId of playlistIds) {
    try {
      const { name, tracks } = await fetchPublicPlaylist(api, spId);
      if (tracks.length === 0) continue;
      let targetId = byName.get(name.trim().toLowerCase());
      if (!targetId) {
        targetId = await api.Playlists.createPlaylist(name);
        byName.set(name.trim().toLowerCase(), targetId);
      }
      const existingPl = await api.Playlists.getPlaylist(targetId);
      const existingKeys = new Set(
        (existingPl?.items || []).map(
          (i: any) => `${(i.track?.title || '').toLowerCase()}::${(i.track?.artists?.[0]?.name || '').toLowerCase()}`,
        ),
      );
      const missing = tracks.filter((t: any) => {
        const k = `${t.title.toLowerCase()}::${(t.artists?.[0]?.name || '').toLowerCase()}`;
        if (existingKeys.has(k)) return false;
        existingKeys.add(k);
        return true;
      });
      if (missing.length > 0) {
        await api.Playlists.addTracks(targetId, missing);
        addedTracks += missing.length;
      }
      syncedPlaylists++;
    } catch (err) {
      if (singlePl) {
        if ((err as { status?: number })?.status === 404) {
          throw new Error(`Spotify playlist "${spId}" was not found or is private (HTTP 404).`);
        }
        throw err;
      }
      // skip private/unreadable playlist on profile sync
    }
  }

  return { syncedPlaylists, addedTracks };
}

function createSpotifySyncView(api: NuclearPluginAPI) {
  return function SpotifySyncView() {
    const [accountInput, setAccountInput] = React.useState('');
    const [status, setStatus] = React.useState('');
    const [busy, setBusy] = React.useState(false);

    React.useEffect(() => {
      (async () => {
        const saved = await api.Settings.get('accountInput');
        if (typeof saved === 'string') setAccountInput(saved);
      })().catch(() => {});
    }, []);

    const handleSync = async () => {
      const val = accountInput.trim();
      if (!val) {
        setStatus('Paste a public Spotify profile URL, username, or playlist URL.');
        return;
      }
      setBusy(true);
      setStatus('Syncing public Spotify playlists...');
      try {
        await api.Settings.set('accountInput', val);
        const res = await syncSpotifyInput(api, val);
        setStatus(`Synced ${res.syncedPlaylists} playlist(s), added ${res.addedTracks} new track(s).`);
      } catch (err: any) {
        setStatus(`Sync failed: ${err?.message || String(err)}`);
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
      gap: '12px',
    };
    const input = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '9px 11px',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.16)',
      background: 'rgba(0,0,0,0.25)',
      color: 'inherit',
      fontSize: '13px',
    };
    const btn = {
      padding: '9px 16px',
      borderRadius: '8px',
      border: '1px solid rgba(255,255,255,0.18)',
      background: 'rgba(30,215,96,0.18)',
      color: 'inherit',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: 600,
      alignSelf: 'flex-start',
    };

    return React.createElement(
      'div',
      { style: { maxWidth: '640px', width: '100%', boxSizing: 'border-box', margin: '0 auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', overflowWrap: 'anywhere' } },
      React.createElement('h1', { style: { fontSize: '22px', fontWeight: 700, margin: 0 } }, 'Spotify Public Playlist Sync'),
      React.createElement(
        'p',
        { style: { margin: 0, fontSize: '13px', opacity: 0.75 } },
        'Import public Spotify playlists without logging in or sharing OAuth tokens.',
      ),
      React.createElement(
        'div',
        { style: card },
        React.createElement('strong', null, 'Spotify Profile URL, Username, or Playlist URL'),
        React.createElement('input', {
          type: 'text',
          value: accountInput,
          onChange: (e: any) => setAccountInput(e.target.value),
          placeholder: 'https://open.spotify.com/user/... or https://open.spotify.com/playlist/...',
          style: input,
        }),
        React.createElement(
          'button',
          { type: 'button', style: btn, disabled: busy, onClick: handleSync },
          busy ? 'Syncing...' : 'Sync Public Playlists',
        ),
      ),
      status
        ? React.createElement(
            'div',
            { style: { padding: '10px 12px', borderRadius: '8px', background: 'rgba(30,215,96,0.12)', fontSize: '13px' } },
            status,
          )
        : null,
    );
  };
}

const plugin: NuclearPlugin = {
  async onLoad() {},
  async onEnable(api: NuclearPluginAPI) {
    if (api?.Settings) {
      api.Settings.register([
        {
          id: 'accountInput',
          title: 'Spotify Profile or Playlist URL',
          description: 'Public Spotify username, profile URL, or playlist URL to sync.',
          category: 'plugins',
          kind: 'string',
          default: '',
          widget: { type: 'text', placeholder: 'https://open.spotify.com/user/... or playlist URL' },
        },
      ]);
    }
    if (api?.Views) {
      api.Views.register({
        id: 'spotify-sync',
        title: 'Spotify Sync',
        icon: 'RefreshCw',
        routes: [{ path: '/', component: createSpotifySyncView(api) }],
      });
    }
  },
  async onDisable(api: NuclearPluginAPI) {
    api?.Views?.unregister('spotify-sync');
  },
};

export default plugin;
