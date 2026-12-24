import { describe, expect, test } from 'bun:test';
import {
  STEAM_ENDPOINT,
  fetchSteamProfile,
  formatHours,
  getFeaturedSteamGame,
  getSegmentCount,
  isActiveSteamStatus,
  parseSteamProfile,
  safeHttpUrl,
  steamHeaderImageUrl,
  steamStoreUrl
} from '../src/lib/steam';

const baseProfile = {
  steam_id: '76561198000000000',
  username: 'imsorx',
  display_name: 'Sourabh',
  profile_url: 'https://steamcommunity.com/id/imsorx/',
  avatar_url: 'https://avatars.steamstatic.com/example.jpg',
  status: 'Online',
  status_code: 1,
  current_game: 'Elden Ring',
  current_game_id: '1245620',
  country: 'IN',
  level: 24,
  games_count: 142,
  total_playtime_hours: 412.5,
  recent_games: [
    { app_id: 1245620, name: 'Elden Ring', playtime_2weeks_hours: 18.4 },
    { app_id: 730, name: 'Counter-Strike 2', playtime_2weeks_hours: 6 }
  ],
  is_public: true,
  last_logoff: '2026-12-24T12:00:00Z',
  fetched_at: '2026-12-24T14:55:00Z'
};

describe('safeHttpUrl', () => {
  test('accepts https and http URLs and trims whitespace', () => {
    expect(safeHttpUrl('  https://steamcommunity.com/id/imsorx/  ')).toBe(
      'https://steamcommunity.com/id/imsorx/'
    );
    expect(safeHttpUrl('http://example.com/profile')).toBe('http://example.com/profile');
  });

  test('rejects unsafe schemes, empty strings, and invalid URLs', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,hi')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl('   ')).toBeNull();
    expect(safeHttpUrl('not a url')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});

describe('formatHours', () => {
  test('formats whole, fractional, large, and zero hours concisely', () => {
    expect(formatHours(6)).toBe('6h');
    expect(formatHours(18.4)).toBe('18.4h');
    expect(formatHours(18.44)).toBe('18.4h');
    expect(formatHours(5649.7)).toBe('5,649.7h');
    expect(formatHours(1000)).toBe('1,000h');
    expect(formatHours(0)).toBe('0h');
  });

  test('returns null for non-finite or negative numbers', () => {
    expect(formatHours(Number.NaN)).toBeNull();
    expect(formatHours(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatHours(-1)).toBeNull();
  });
});

describe('isActiveSteamStatus', () => {
  test('returns true when in-game or status_code > 0', () => {
    expect(isActiveSteamStatus({ current_game: 'Elden Ring', status_code: 0 })).toBe(true);
    expect(isActiveSteamStatus({ current_game: undefined, status_code: 1 })).toBe(true);
  });

  test('returns false when offline and no current game', () => {
    expect(isActiveSteamStatus({ current_game: '', status_code: 0 })).toBe(false);
    expect(isActiveSteamStatus({ current_game: '   ', status_code: 0 })).toBe(false);
  });
});

describe('parseSteamProfile', () => {
  test('parses a complete public profile', () => {
    const parsed = parseSteamProfile(baseProfile);
    expect(parsed).toEqual(baseProfile);
  });

  test('parses a minimal private profile', () => {
    const privatePayload = {
      steam_id: '76561198000000000',
      username: 'imsorx',
      display_name: 'Sourabh',
      profile_url: 'https://steamcommunity.com/id/imsorx/',
      avatar_url: '',
      status: 'Offline',
      status_code: 0,
      is_public: false,
      fetched_at: '2026-12-24T14:55:00Z'
    };
    expect(parseSteamProfile(privatePayload)).toEqual(privatePayload);
  });

  test('preserves valid zero values for optional numeric fields', () => {
    const zeroPayload = {
      ...baseProfile,
      level: 0,
      games_count: 0,
      total_playtime_hours: 0
    };
    const parsed = parseSteamProfile(zeroPayload);
    expect(parsed?.level).toBe(0);
    expect(parsed?.games_count).toBe(0);
    expect(parsed?.total_playtime_hours).toBe(0);
  });

  test('filters out malformed recent_games entries', () => {
    const parsed = parseSteamProfile({
      ...baseProfile,
      recent_games: [
        { app_id: 730, name: 'Counter-Strike 2', playtime_2weeks_hours: 2.5 },
        { app_id: Number.NaN, name: 'Bad ID', playtime_2weeks_hours: 1 },
        { app_id: 1, name: '   ', playtime_2weeks_hours: 1 },
        { app_id: 2, name: 'Negative', playtime_2weeks_hours: -3 },
        null
      ]
    });
    expect(parsed?.recent_games).toEqual([
      { app_id: 730, name: 'Counter-Strike 2', playtime_2weeks_hours: 2.5 }
    ]);
  });

  test('rejects null, primitives, arrays, and incomplete objects', () => {
    expect(parseSteamProfile(null)).toBeNull();
    expect(parseSteamProfile('oops')).toBeNull();
    expect(parseSteamProfile([])).toBeNull();
    expect(parseSteamProfile({ ...baseProfile, username: 123 })).toBeNull();
    expect(parseSteamProfile({ ...baseProfile, status: undefined })).toBeNull();
    expect(parseSteamProfile({ ...baseProfile, is_public: 'true' })).toBeNull();
    expect(parseSteamProfile({ ...baseProfile, status_code: Number.NaN })).toBeNull();
  });
});

describe('fetchSteamProfile', () => {
  test('requests STEAM_ENDPOINT with Accept JSON header and returns parsed profile', async () => {
    let seenUrl = '';
    let seenAccept: string | null = null;
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenAccept = new Headers(init?.headers).get('Accept');
      return new Response(JSON.stringify(baseProfile), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as typeof fetch;

    const result = await fetchSteamProfile(undefined, mockFetch);
    expect(seenUrl).toBe('https://steamtag.sorx.space/v1/imsorx?include=games,recent');
    expect(seenUrl).toBe(STEAM_ENDPOINT);
    expect(seenAccept).toBe('application/json');
    expect(result.username).toBe('imsorx');
  });

  test('throws on non-2xx responses', async () => {
    const mockFetch = (async () => new Response('boom', { status: 502 })) as typeof fetch;
    await expect(fetchSteamProfile(undefined, mockFetch)).rejects.toThrow(/502/);
  });

  test('throws on malformed JSON', async () => {
    const mockFetch = (async () => new Response('{not-json', { status: 200 })) as typeof fetch;
    await expect(fetchSteamProfile(undefined, mockFetch)).rejects.toThrow();
  });

  test('throws on structurally invalid payload', async () => {
    const mockFetch = (async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 })) as typeof fetch;
    await expect(fetchSteamProfile(undefined, mockFetch)).rejects.toThrow(/Invalid Steam profile/);
  });

  test('aborts when timeout expires', async () => {
    const mockFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      })) as typeof fetch;

    await expect(fetchSteamProfile(undefined, mockFetch, 15)).rejects.toThrow(/Abort/i);
  });

  test('aborts when caller signal aborts', async () => {
    const caller = new AbortController();
    const mockFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      })) as typeof fetch;

    const promise = fetchSteamProfile(caller.signal, mockFetch, 5000);
    caller.abort();
    await expect(promise).rejects.toThrow(/Abort/i);
  });
});

describe('steamStoreUrl and steamHeaderImageUrl', () => {
  test('builds valid Steam Store and header artwork URLs for numeric app IDs', () => {
    expect(steamStoreUrl(2073850)).toBe('https://store.steampowered.com/app/2073850');
    expect(steamStoreUrl(' 730 ')).toBe('https://store.steampowered.com/app/730');
    expect(steamHeaderImageUrl('2073850')).toBe(
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2073850/header.jpg'
    );
  });

  test('rejects non-numeric, empty, negative, or oversized app IDs', () => {
    expect(steamStoreUrl('../bad')).toBeNull();
    expect(steamStoreUrl('')).toBeNull();
    expect(steamStoreUrl(-1)).toBeNull();
    expect(steamStoreUrl('1234567890123')).toBeNull();
    expect(steamHeaderImageUrl('abc')).toBeNull();
    expect(steamHeaderImageUrl(undefined)).toBeNull();
  });
});

describe('getFeaturedSteamGame', () => {
  test('prefers current_game when playing', () => {
    expect(getFeaturedSteamGame(baseProfile)).toEqual({
      name: 'Elden Ring',
      appId: '1245620',
      isLive: true
    });
  });

  test('falls back to matching recent game app_id if current_game_id is absent', () => {
    expect(
      getFeaturedSteamGame({
        ...baseProfile,
        current_game: 'Counter-Strike 2',
        current_game_id: undefined
      })
    ).toEqual({
      name: 'Counter-Strike 2',
      appId: '730',
      isLive: true
    });
  });

  test('falls back to top recent game when offline', () => {
    expect(
      getFeaturedSteamGame({
        ...baseProfile,
        current_game: undefined,
        current_game_id: undefined,
        status_code: 0
      })
    ).toEqual({
      name: 'Elden Ring',
      appId: '1245620',
      isLive: false
    });
  });

  test('returns null when offline and no recent games', () => {
    expect(
      getFeaturedSteamGame({
        ...baseProfile,
        current_game: undefined,
        current_game_id: undefined,
        recent_games: []
      })
    ).toBeNull();
  });
});

describe('getSegmentCount', () => {
  test('scales proportionally with minimum 1 for positive hours', () => {
    expect(getSegmentCount(37.1, 37.1, 16)).toBe(16);
    expect(getSegmentCount(21.1, 37.1, 16)).toBe(9);
    expect(getSegmentCount(0.5, 37.1, 16)).toBe(1);
    expect(getSegmentCount(0, 37.1, 16)).toBe(0);
    expect(getSegmentCount(10, 0, 16)).toBe(0);
    expect(getSegmentCount(Number.NaN, 10, 16)).toBe(0);
  });
});
