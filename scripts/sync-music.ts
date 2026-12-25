import type { MusicTrack } from '../src/types';

const MUSIC_FILE = new URL('../src/data/music.json', import.meta.url);
const ITUNES_SEARCH_API = 'https://itunes.apple.com/search';
const ITUNES_LOOKUP_API = 'https://itunes.apple.com/lookup';
const PREVIEW_DURATION_SECONDS = 30;
const MAX_TRACKS = 3;

export interface SyncArgs {
  query: string | null;
  spotifyUrl: string | null;
  playlistUrl: string | null;
}

export interface PlaylistTrackQuery {
  title: string;
  artist: string;
}

const SPOTIFY_PLAYLIST_ID_RE = /^[A-Za-z0-9]+$/;

export function extractSpotifyPlaylistId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.hostname !== 'open.spotify.com') return null;
    const match = parsed.pathname.match(/^\/playlist\/([^/]+)/);
    const id = match?.[1] ?? '';
    return SPOTIFY_PLAYLIST_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function parseSpotifyEmbedTracks(
  html: string,
  maxTracks = MAX_TRACKS
): PlaylistTrackQuery[] {
  if (maxTracks <= 0) return [];
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) return [];

  let payload: unknown;
  try {
    payload = JSON.parse(match[1]);
  } catch {
    return [];
  }

  if (!isRecord(payload)) return [];
  const props = isRecord(payload.props) ? payload.props : null;
  const pageProps = props && isRecord(props.pageProps) ? props.pageProps : null;
  const state = pageProps && isRecord(pageProps.state) ? pageProps.state : null;
  const data = state && isRecord(state.data) ? state.data : null;
  const entity = data && isRecord(data.entity) ? data.entity : null;
  const rawList = entity && Array.isArray(entity.trackList) ? entity.trackList : null;
  if (!rawList) return [];

  const valid: PlaylistTrackQuery[] = [];
  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const title = typeof item.title === 'string' ? item.title.replace(/\u00a0/g, ' ').trim() : '';
    const artist =
      typeof item.subtitle === 'string' ? item.subtitle.replace(/\u00a0/g, ' ').trim() : '';
    if (title && artist) {
      valid.push({ title, artist });
    }
  }

  return valid.slice(-maxTracks).reverse();
}

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function trackKey(track: Pick<MusicTrack, 'title' | 'artist'>): string {
  return `${track.artist.trim().toLowerCase()}::${track.title.trim().toLowerCase()}`;
}

export function upsertMusicTrack(
  existing: MusicTrack[],
  next: MusicTrack,
  maxTracks = MAX_TRACKS
): MusicTrack[] {
  const nextKey = trackKey(next);
  const filtered = existing.filter((item) => {
    if (
      next.itunes_track_id != null &&
      item.itunes_track_id != null &&
      item.itunes_track_id === next.itunes_track_id
    ) {
      return false;
    }
    return trackKey(item) !== nextKey;
  });
  return [next, ...filtered].slice(0, Math.max(0, maxTracks));
}

export function parseSyncArgs(argv: string[]): SyncArgs {
  const queryParts: string[] = [];
  let spotifyUrl: string | null = null;
  let playlistUrl: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--spotify') {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        spotifyUrl = next.trim() || null;
        i += 1;
      }
      continue;
    }
    if (arg.startsWith('--spotify=')) {
      spotifyUrl = arg.slice('--spotify='.length).trim() || null;
      continue;
    }
    if (arg === '--playlist') {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        playlistUrl = next.trim() || null;
        i += 1;
      }
      continue;
    }
    if (arg.startsWith('--playlist=')) {
      playlistUrl = arg.slice('--playlist='.length).trim() || null;
      continue;
    }
    queryParts.push(arg);
  }

  const query = queryParts.join(' ').trim();
  return {
    query: query || null,
    spotifyUrl,
    playlistUrl
  };
}

export function parseItunesResult(
  payload: unknown,
  spotifyUrl?: string | null
): MusicTrack | null {
  if (!isRecord(payload) || !Array.isArray(payload.results) || payload.results.length === 0) {
    return null;
  }

  const first = payload.results[0];
  if (!isRecord(first)) return null;

  const title = typeof first.trackName === 'string' ? first.trackName.trim() : '';
  const artist = typeof first.artistName === 'string' ? first.artistName.trim() : '';
  const previewUrl =
    typeof first.previewUrl === 'string' ? safeHttpUrl(first.previewUrl) : null;

  if (!title || !artist || !previewUrl) {
    return null;
  }

  const track: MusicTrack = {
    title,
    artist,
    preview_url: previewUrl,
    duration_seconds: PREVIEW_DURATION_SECONDS
  };

  if (typeof first.collectionName === 'string') {
    const album = first.collectionName.trim();
    if (album) track.album = album;
  }

  if (typeof first.artworkUrl100 === 'string') {
    const upgraded = first.artworkUrl100.replace('100x100bb', '300x300bb');
    const artwork = safeHttpUrl(upgraded);
    if (artwork) track.artwork_url = artwork;
  }

  const safeSpotify = safeHttpUrl(spotifyUrl);
  if (safeSpotify) {
    track.spotify_url = safeSpotify;
  }

  if (
    typeof first.trackId === 'number' &&
    Number.isFinite(first.trackId) &&
    first.trackId > 0
  ) {
    track.itunes_track_id = first.trackId;
  }

  return track;
}

async function fetchJson(url: string): Promise<unknown | null> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'sorx-space-sync'
      }
    });
  } catch {
    console.log('[sync:music] Network error reaching iTunes API; keeping existing src/data/music.json');
    return null;
  }

  if (!res.ok) {
    console.log(`[sync:music] iTunes API returned ${res.status}; keeping existing src/data/music.json`);
    return null;
  }

  try {
    return await res.json();
  } catch {
    console.log('[sync:music] Invalid JSON from iTunes API; keeping existing src/data/music.json');
    return null;
  }
}

async function readExistingTracks(): Promise<MusicTrack[]> {
  try {
    const file = Bun.file(MUSIC_FILE);
    if (!(await file.exists())) return [];
    const raw: unknown = await file.json();
    const list = Array.isArray(raw) ? raw : isRecord(raw) ? [raw] : [];
    const tracks: MusicTrack[] = [];
    for (const item of list) {
      if (!isRecord(item)) continue;
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const artist = typeof item.artist === 'string' ? item.artist.trim() : '';
      if (!title || !artist) continue;
      const preview =
        typeof item.preview_url === 'string' ? (safeHttpUrl(item.preview_url) ?? '') : '';
      const entry: MusicTrack = { title, artist, preview_url: preview };
      if (typeof item.album === 'string' && item.album.trim()) entry.album = item.album.trim();
      if (typeof item.artwork_url === 'string') {
        const art = safeHttpUrl(item.artwork_url);
        if (art) entry.artwork_url = art;
      }
      if (typeof item.spotify_url === 'string') {
        const sp = safeHttpUrl(item.spotify_url);
        if (sp) entry.spotify_url = sp;
      }
      if (
        typeof item.itunes_track_id === 'number' &&
        Number.isFinite(item.itunes_track_id) &&
        item.itunes_track_id > 0
      ) {
        entry.itunes_track_id = item.itunes_track_id;
      }
      if (
        typeof item.duration_seconds === 'number' &&
        Number.isFinite(item.duration_seconds) &&
        item.duration_seconds > 0
      ) {
        entry.duration_seconds = item.duration_seconds;
      }
      tracks.push(entry);
    }
    return tracks;
  } catch {
    return [];
  }
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (!res.ok) {
      console.log(`[sync:music] Spotify embed returned ${res.status}; keeping existing src/data/music.json`);
      return null;
    }
    return await res.text();
  } catch {
    console.log('[sync:music] Network error reaching Spotify embed; keeping existing src/data/music.json');
    return null;
  }
}

async function syncMusic(): Promise<void> {
  const args = parseSyncArgs(process.argv.slice(2));
  const existing = await readExistingTracks();
  const defaultSpotify = existing.find((t) => t.spotify_url)?.spotify_url ?? null;

  if (args.playlistUrl) {
    const playlistId = extractSpotifyPlaylistId(args.playlistUrl);
    if (!playlistId) {
      console.log('[sync:music] Invalid Spotify playlist URL; keeping existing src/data/music.json');
      return;
    }
    const cleanPlaylistUrl = `https://open.spotify.com/playlist/${playlistId}`;
    const html = await fetchText(`https://open.spotify.com/embed/playlist/${playlistId}`);
    if (!html) return;

    const latest = parseSpotifyEmbedTracks(html, MAX_TRACKS);
    if (latest.length === 0) {
      console.log('[sync:music] Could not parse tracks from Spotify embed; keeping existing src/data/music.json');
      return;
    }

    const synced: MusicTrack[] = [];
    for (const item of latest) {
      const searchQuery = `${item.artist.replace(/,/g, '')} ${item.title}`;
      const url = `${ITUNES_SEARCH_API}?term=${encodeURIComponent(searchQuery)}&entity=song&limit=1`;
      const payload = await fetchJson(url);
      const track = payload ? parseItunesResult(payload, args.spotifyUrl ?? cleanPlaylistUrl) : null;
      if (track) {
        synced.push(track);
      } else {
        console.log(`[sync:music] Skipping unmatched track: ${item.artist} — ${item.title}`);
      }
    }

    if (synced.length === 0) {
      console.log('[sync:music] No playlist tracks matched on iTunes; keeping existing src/data/music.json');
      return;
    }

    await Bun.write(MUSIC_FILE, `${JSON.stringify(synced, null, 2)}\n`);
    console.log(`[sync:music] Synced latest ${synced.length} track(s) from Spotify playlist ${playlistId}`);
    return;
  }

  if (args.query) {
    const url = `${ITUNES_SEARCH_API}?term=${encodeURIComponent(args.query)}&entity=song&limit=1`;
    const payload = await fetchJson(url);
    if (!payload) return;

    const spotifyUrl = args.spotifyUrl ?? defaultSpotify;
    const track = parseItunesResult(payload, spotifyUrl);
    if (!track) {
      console.log('[sync:music] No matching track with preview URL found; keeping existing src/data/music.json');
      return;
    }

    const updated = upsertMusicTrack(existing, track, MAX_TRACKS);
    await Bun.write(MUSIC_FILE, `${JSON.stringify(updated, null, 2)}\n`);
    console.log(`[sync:music] Updated src/data/music.json (${updated.length}/${MAX_TRACKS}) -> ${track.artist} — ${track.title}`);
    return;
  }

  const refreshable = existing.filter(
    (t) => typeof t.itunes_track_id === 'number' && t.itunes_track_id > 0
  );
  if (refreshable.length === 0) {
    console.log('Usage: bun run sync:music "<artist song>" [--spotify "<url>"]');
    return;
  }

  const refreshed: MusicTrack[] = [];
  for (const item of existing.slice(0, MAX_TRACKS)) {
    if (!item.itunes_track_id) {
      refreshed.push(item);
      continue;
    }
    const url = `${ITUNES_LOOKUP_API}?id=${encodeURIComponent(String(item.itunes_track_id))}`;
    const payload = await fetchJson(url);
    if (!payload) {
      refreshed.push(item);
      continue;
    }
    const spotifyUrl = args.spotifyUrl ?? item.spotify_url ?? defaultSpotify;
    const next = parseItunesResult(payload, spotifyUrl);
    refreshed.push(next ?? item);
  }

  await Bun.write(MUSIC_FILE, `${JSON.stringify(refreshed, null, 2)}\n`);
  console.log(`[sync:music] Refreshed ${refreshed.length} track(s) in src/data/music.json`);
}

if (import.meta.main) {
  await syncMusic();
}
