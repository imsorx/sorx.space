import type { MusicTrack } from '../src/types';

const MUSIC_FILE = new URL('../src/data/music.json', import.meta.url);
const ITUNES_SEARCH_API = 'https://itunes.apple.com/search';
const ITUNES_LOOKUP_API = 'https://itunes.apple.com/lookup';
const PREVIEW_DURATION_SECONDS = 30;

export interface SyncArgs {
  query: string | null;
  spotifyUrl: string | null;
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

export function parseSyncArgs(argv: string[]): SyncArgs {
  const queryParts: string[] = [];
  let spotifyUrl: string | null = null;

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
    queryParts.push(arg);
  }

  const query = queryParts.join(' ').trim();
  return {
    query: query || null,
    spotifyUrl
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

async function readExistingTrack(): Promise<Partial<MusicTrack> | null> {
  try {
    const file = Bun.file(MUSIC_FILE);
    if (!(await file.exists())) return null;
    const raw: unknown = await file.json();
    return isRecord(raw) ? (raw as Partial<MusicTrack>) : null;
  } catch {
    return null;
  }
}

async function syncMusic(): Promise<void> {
  const args = parseSyncArgs(process.argv.slice(2));
  const existing = await readExistingTrack();

  let requestUrl: string;
  if (args.query) {
    requestUrl = `${ITUNES_SEARCH_API}?term=${encodeURIComponent(args.query)}&entity=song&limit=1`;
  } else if (
    typeof existing?.itunes_track_id === 'number' &&
    Number.isFinite(existing.itunes_track_id) &&
    existing.itunes_track_id > 0
  ) {
    requestUrl = `${ITUNES_LOOKUP_API}?id=${encodeURIComponent(String(existing.itunes_track_id))}`;
  } else {
    console.log('Usage: bun run sync:music "<artist song>" [--spotify "<url>"]');
    return;
  }

  let res: Response;
  try {
    res = await fetch(requestUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'sorx-space-sync'
      }
    });
  } catch {
    console.log('[sync:music] Network error reaching iTunes API; keeping existing src/data/music.json');
    return;
  }

  if (!res.ok) {
    console.log(`[sync:music] iTunes API returned ${res.status}; keeping existing src/data/music.json`);
    return;
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    console.log('[sync:music] Invalid JSON from iTunes API; keeping existing src/data/music.json');
    return;
  }

  const spotifyUrl = args.spotifyUrl ?? (args.query ? null : existing?.spotify_url ?? null);
  const track = parseItunesResult(payload, spotifyUrl);
  if (!track) {
    console.log('[sync:music] No matching track with preview URL found; keeping existing src/data/music.json');
    return;
  }

  await Bun.write(MUSIC_FILE, `${JSON.stringify(track, null, 2)}\n`);
  console.log(`[sync:music] Updated src/data/music.json -> ${track.artist} — ${track.title}`);
}

if (import.meta.main) {
  await syncMusic();
}
