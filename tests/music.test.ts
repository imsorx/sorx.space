import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_PREVIEW_SECONDS,
  MAX_MUSIC_TRACKS,
  TOTAL_PROGRESS_SEGMENTS,
  attachAudioController,
  formatTime,
  getProgressSegments,
  getSeekTime,
  parseMusicTrack,
  parseMusicTracks,
  type AudioElementLike
} from '../src/lib/music';
import {
  extractSpotifyPlaylistId,
  parseItunesResult,
  parseSpotifyEmbedTracks,
  parseSyncArgs,
  upsertMusicTrack
} from '../scripts/sync-music';

describe('music constants', () => {
  test('exports expected defaults', () => {
    expect(DEFAULT_PREVIEW_SECONDS).toBe(30);
    expect(TOTAL_PROGRESS_SEGMENTS).toBe(24);
  });
});

describe('formatTime', () => {
  test('formats finite non-negative seconds as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(8.7)).toBe('0:08');
    expect(formatTime(30)).toBe('0:30');
    expect(formatTime(65)).toBe('1:05');
  });

  test('clamps negative, NaN, and infinite values to 0:00', () => {
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('getProgressSegments', () => {
  test('maps currentTime across totalSegments with clamping', () => {
    expect(getProgressSegments(0, 30, 24)).toBe(0);
    expect(getProgressSegments(15, 30, 24)).toBe(12);
    expect(getProgressSegments(30, 30, 24)).toBe(24);
    expect(getProgressSegments(40, 30, 24)).toBe(24);
  });

  test('returns 0 for invalid duration, currentTime, or segment count', () => {
    expect(getProgressSegments(10, 0, 24)).toBe(0);
    expect(getProgressSegments(10, -5, 24)).toBe(0);
    expect(getProgressSegments(10, Number.NaN, 24)).toBe(0);
    expect(getProgressSegments(Number.NaN, 30, 24)).toBe(0);
    expect(getProgressSegments(-2, 30, 24)).toBe(0);
    expect(getProgressSegments(15, 30, 0)).toBe(0);
  });
});

describe('getSeekTime', () => {
  test('computes seek timestamp for valid segment indices', () => {
    expect(getSeekTime(0, 24, 30)).toBe(0);
    expect(getSeekTime(12, 24, 30)).toBe(15);
    expect(getSeekTime(23, 24, 30)).toBeCloseTo((23 / 24) * 30, 6);
  });

  test('returns null for out-of-range segments or invalid duration', () => {
    expect(getSeekTime(-1, 24, 30)).toBeNull();
    expect(getSeekTime(24, 24, 30)).toBeNull();
    expect(getSeekTime(5, 0, 30)).toBeNull();
    expect(getSeekTime(5, 24, 0)).toBeNull();
    expect(getSeekTime(5, 24, Number.NaN)).toBeNull();
    expect(getSeekTime(5, 24, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('parseMusicTrack', () => {
  test('parses a complete valid track', () => {
    const raw = {
      title: 'Midnight City',
      artist: 'M83',
      album: "Hurry Up, We're Dreaming",
      artwork_url: 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg',
      preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a',
      spotify_url: 'https://open.spotify.com/track/123',
      itunes_track_id: 472909800,
      duration_seconds: 30
    };
    expect(parseMusicTrack(raw)).toEqual(raw);
  });

  test('normalizes empty or unsafe preview_url to empty string', () => {
    expect(
      parseMusicTrack({
        title: 'Midnight City',
        artist: 'M83',
        preview_url: ''
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: ''
    });

    expect(
      parseMusicTrack({
        title: 'Midnight City',
        artist: 'M83',
        preview_url: 'javascript:alert(1)'
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: ''
    });
  });

  test('omits unsafe optional URLs and invalid optional numeric fields', () => {
    expect(
      parseMusicTrack({
        title: '  Midnight City  ',
        artist: '  M83 ',
        album: '   ',
        artwork_url: 'data:text/html,boom',
        preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a',
        spotify_url: 'javascript:alert(1)',
        itunes_track_id: -1,
        duration_seconds: 0
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a'
    });
  });

  test('returns null for non-objects or missing title/artist', () => {
    expect(parseMusicTrack(null)).toBeNull();
    expect(parseMusicTrack([])).toBeNull();
    expect(parseMusicTrack('oops')).toBeNull();
    expect(parseMusicTrack({ artist: 'M83', preview_url: '' })).toBeNull();
    expect(parseMusicTrack({ title: '  ', artist: 'M83', preview_url: '' })).toBeNull();
    expect(parseMusicTrack({ title: 'Midnight City', artist: '', preview_url: '' })).toBeNull();
  });
});

describe('parseMusicTracks', () => {
  const mk = (title: string, id: number) => ({
    title,
    artist: 'Lane 8',
    preview_url: `https://audio-ssl.itunes.apple.com/${id}.m4a`,
    itunes_track_id: id
  });

  test('parses arrays, filters invalid entries, and caps at MAX_MUSIC_TRACKS (3)', () => {
    expect(MAX_MUSIC_TRACKS).toBe(3);
    const result = parseMusicTracks([
      mk('One', 1),
      { bad: true },
      mk('Two', 2),
      mk('Three', 3),
      mk('Four', 4)
    ]);
    expect(result.map((t) => t.title)).toEqual(['One', 'Two', 'Three']);
  });

  test('accepts a legacy single track object and returns [] for invalid values', () => {
    expect(parseMusicTracks(mk('Solo', 9)).map((t) => t.title)).toEqual(['Solo']);
    expect(parseMusicTracks(null)).toEqual([]);
    expect(parseMusicTracks('bad')).toEqual([]);
  });
});

describe('upsertMusicTrack', () => {
  const mk = (title: string, artist: string, id: number) => ({
    title,
    artist,
    preview_url: `https://audio-ssl.itunes.apple.com/${id}.m4a`,
    itunes_track_id: id,
    duration_seconds: 30
  });

  test('prepends new track, dedupes by itunes_track_id or title+artist, and caps at 3', () => {
    const existing = [mk('One', 'A', 1), mk('Two', 'B', 2), mk('Three', 'C', 3)];
    const moved = upsertMusicTrack(existing, mk('Two', 'B', 2));
    expect(moved.map((t) => t.title)).toEqual(['Two', 'One', 'Three']);

    const added = upsertMusicTrack(existing, mk('Four', 'D', 4));
    expect(added.map((t) => t.title)).toEqual(['Four', 'One', 'Two']);

    const dedupedByName = upsertMusicTrack(existing, mk('one', 'a', 99));
    expect(dedupedByName.map((t) => t.itunes_track_id)).toEqual([99, 2, 3]);
  });
});

describe('parseSyncArgs', () => {
  test('joins positional query words when no flags are provided', () => {
    expect(parseSyncArgs(['M83', 'Midnight', 'City'])).toEqual({
      query: 'M83 Midnight City',
      spotifyUrl: null,
      playlistUrl: null
    });
  });

  test('extracts --spotify flag alongside query', () => {
    expect(
      parseSyncArgs(['M83 Midnight City', '--spotify', 'https://open.spotify.com/track/123'])
    ).toEqual({
      query: 'M83 Midnight City',
      spotifyUrl: 'https://open.spotify.com/track/123',
      playlistUrl: null
    });
  });

  test('supports --spotify without a query and empty argv', () => {
    expect(parseSyncArgs(['--spotify', 'https://open.spotify.com/playlist/abc'])).toEqual({
      query: null,
      spotifyUrl: 'https://open.spotify.com/playlist/abc',
      playlistUrl: null
    });
    expect(parseSyncArgs(['--playlist', 'https://open.spotify.com/playlist/5fTKp5LmRtEKs8OB9yyDlP'])).toEqual({
      query: null,
      spotifyUrl: null,
      playlistUrl: 'https://open.spotify.com/playlist/5fTKp5LmRtEKs8OB9yyDlP'
    });
    expect(parseSyncArgs(['--playlist=https://open.spotify.com/playlist/5fTKp5LmRtEKs8OB9yyDlP'])).toEqual({
      query: null,
      spotifyUrl: null,
      playlistUrl: 'https://open.spotify.com/playlist/5fTKp5LmRtEKs8OB9yyDlP'
    });
    expect(parseSyncArgs([])).toEqual({
      query: null,
      spotifyUrl: null,
      playlistUrl: null
    });
  });
});

describe('extractSpotifyPlaylistId and parseSpotifyEmbedTracks', () => {
  test('extracts valid playlist IDs and rejects non-playlist URLs', () => {
    expect(
      extractSpotifyPlaylistId(
        'https://open.spotify.com/playlist/5fTKp5LmRtEKs8OB9yyDlP?si=31JF-nCZSOuSaE_YwNaoHQ'
      )
    ).toBe('5fTKp5LmRtEKs8OB9yyDlP');
    expect(extractSpotifyPlaylistId('https://open.spotify.com/track/123')).toBeNull();
    expect(extractSpotifyPlaylistId('https://example.com/playlist/abc')).toBeNull();
    expect(extractSpotifyPlaylistId('not-a-url')).toBeNull();
  });

  test('returns the last N tracks newest-first and normalizes nbsp in artists', () => {
    const nextData = {
      props: {
        pageProps: {
          state: {
            data: {
              entity: {
                trackList: [
                  { title: 'Old Track', subtitle: 'Artist Zero' },
                  { title: 'Kamili', subtitle: 'Francis Mercier,\u00a0Nitefreak' },
                  { title: 'Memories', subtitle: 'Sultan + Shepard,\u00a0The Kite String Tangle' },
                  { title: 'Quiet Rush', subtitle: 'Lane 8,\u00a0Sultan + Shepard' }
                ]
              }
            }
          }
        }
      }
    };
    const html = `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></html>`;

    expect(parseSpotifyEmbedTracks(html, 3)).toEqual([
      { title: 'Quiet Rush', artist: 'Lane 8, Sultan + Shepard' },
      { title: 'Memories', artist: 'Sultan + Shepard, The Kite String Tangle' },
      { title: 'Kamili', artist: 'Francis Mercier, Nitefreak' }
    ]);
  });

  test('returns [] when __NEXT_DATA__ is missing or malformed', () => {
    expect(parseSpotifyEmbedTracks('<html></html>', 3)).toEqual([]);
    expect(
      parseSpotifyEmbedTracks('<script id="__NEXT_DATA__">{bad-json</script>', 3)
    ).toEqual([]);
  });
});

describe('parseItunesResult', () => {
  test('maps a valid iTunes payload and upgrades artwork to 300x300bb', () => {
    const payload = {
      resultCount: 1,
      results: [
        {
          trackId: 472909800,
          trackName: 'Midnight City',
          artistName: 'M83',
          collectionName: "Hurry Up, We're Dreaming",
          artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg',
          previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/preview.m4a'
        }
      ]
    };

    expect(parseItunesResult(payload, 'https://open.spotify.com/track/123')).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      album: "Hurry Up, We're Dreaming",
      artwork_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music/300x300bb.jpg',
      preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/preview.m4a',
      spotify_url: 'https://open.spotify.com/track/123',
      itunes_track_id: 472909800,
      duration_seconds: 30
    });
  });

  test('omits unsafe spotify_url', () => {
    const payload = {
      results: [
        {
          trackId: 1,
          trackName: 'Midnight City',
          artistName: 'M83',
          previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a'
        }
      ]
    };
    const track = parseItunesResult(payload, 'javascript:alert(1)');
    expect(track).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a',
      itunes_track_id: 1,
      duration_seconds: 30
    });
    expect(track?.spotify_url).toBeUndefined();
  });

  test('returns null for empty results, missing/unsafe previewUrl, or malformed payload', () => {
    expect(parseItunesResult({ results: [] })).toBeNull();
    expect(
      parseItunesResult({
        results: [{ trackName: 'Midnight City', artistName: 'M83' }]
      })
    ).toBeNull();
    expect(
      parseItunesResult({
        results: [
          {
            trackName: 'Midnight City',
            artistName: 'M83',
            previewUrl: 'javascript:alert(1)'
          }
        ]
      })
    ).toBeNull();
    expect(parseItunesResult(null)).toBeNull();
    expect(parseItunesResult({ results: 'not-an-array' })).toBeNull();
  });
});

function createFakeAudio() {
  const listeners = new Map<string, Set<() => void>>();
  let loadCalls = 0;
  let pauseCalls = 0;
  let playCalls = 0;
  let nextPlay: () => Promise<void> = () => Promise.resolve();

  const el: AudioElementLike = {
    src: '',
    currentTime: 0,
    duration: 30,
    play() {
      playCalls += 1;
      return nextPlay();
    },
    pause() {
      pauseCalls += 1;
    },
    load() {
      loadCalls += 1;
      el.currentTime = 0;
    },
    addEventListener(type, fn) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    }
  };

  return {
    el,
    emit(type: string) {
      for (const fn of listeners.get(type) ?? []) fn();
    },
    setNextPlay(fn: () => Promise<void>) {
      nextPlay = fn;
    },
    counts() {
      return { loadCalls, pauseCalls, playCalls };
    }
  };
}

describe('attachAudioController', () => {
  test('ignores overlapping togglePlay calls while play() is pending', async () => {
    const fake = createFakeAudio();
    let resolvePlay!: () => void;
    fake.setNextPlay(() => new Promise<void>((res) => { resolvePlay = res; }));

    let playing = false;
    let error = false;
    const ctrl = attachAudioController(fake.el, {
      onPlayingChange: (v) => { playing = v; },
      onTimeChange: () => {},
      onDurationChange: () => {},
      onErrorChange: (v) => { error = v; }
    });

    const first = ctrl.togglePlay();
    const second = ctrl.togglePlay();
    resolvePlay();
    await Promise.all([first, second]);

    expect(fake.counts().playCalls).toBe(1);
    expect(playing).toBe(true);
    expect(error).toBe(false);
    ctrl.dispose();
  });

  test('ignores rejected play() promise after dispose()', async () => {
    const fake = createFakeAudio();
    let rejectPlay!: (err: unknown) => void;
    fake.setNextPlay(() => new Promise<void>((_res, rej) => { rejectPlay = rej; }));

    let errorCalls = 0;
    const ctrl = attachAudioController(fake.el, {
      onPlayingChange: () => {},
      onTimeChange: () => {},
      onDurationChange: () => {},
      onErrorChange: (v) => { if (v) errorCalls += 1; }
    });

    const pending = ctrl.togglePlay();
    ctrl.dispose();
    rejectPlay(new Error('interrupted by pause'));
    await pending;

    expect(fake.counts().pauseCalls).toBe(1);
    expect(errorCalls).toBe(0);
  });

  test('syncs playing state from external play and pause events', () => {
    const fake = createFakeAudio();
    let playing = false;
    const ctrl = attachAudioController(fake.el, {
      onPlayingChange: (v) => { playing = v; },
      onTimeChange: () => {},
      onDurationChange: () => {},
      onErrorChange: () => {}
    });

    fake.emit('play');
    expect(playing).toBe(true);
    fake.emit('pause');
    expect(playing).toBe(false);
    ctrl.dispose();
  });

  test('resets currentTime to 0 and calls load() when retrying after an error', async () => {
    const fake = createFakeAudio();
    fake.el.currentTime = 14;
    let time = 14;
    let error = false;
    const ctrl = attachAudioController(fake.el, {
      onPlayingChange: () => {},
      onTimeChange: (v) => { time = v; },
      onDurationChange: () => {},
      onErrorChange: (v) => { error = v; }
    });

    fake.emit('error');
    expect(error).toBe(true);

    await ctrl.togglePlay();
    expect(fake.counts().loadCalls).toBe(1);
    expect(time).toBe(0);
    expect(error).toBe(false);
    ctrl.dispose();
  });

  test('switchSource resets internal playing state so immediate togglePlay starts new track', async () => {
    const fake = createFakeAudio();
    let playing = false;
    let time = 12;
    let error = true;
    const ctrl = attachAudioController(fake.el, {
      onPlayingChange: (v) => { playing = v; },
      onTimeChange: (v) => { time = v; },
      onDurationChange: () => {},
      onErrorChange: (v) => { error = v; }
    });

    await ctrl.togglePlay();
    expect(playing).toBe(true);

    ctrl.switchSource('https://audio-ssl.itunes.apple.com/next.m4a');
    expect(playing).toBe(false);
    expect(time).toBe(0);
    expect(error).toBe(false);
    expect(fake.el.src).toBe('https://audio-ssl.itunes.apple.com/next.m4a');

    await ctrl.togglePlay();
    expect(fake.counts().playCalls).toBe(2);
    expect(playing).toBe(true);
    ctrl.dispose();
  });
});
