import type { SteamProfile, SteamRecentGame } from '../types';

export const STEAMTAG_BASE_URL = 'https://steamtag.sorx.space';
export const STEAM_USERNAME = 'imsorx';
export const STEAM_ENDPOINT = `${STEAMTAG_BASE_URL}/v1/${STEAM_USERNAME}?include=games,recent`;
export const STEAM_FALLBACK_URL = `https://steamcommunity.com/id/${STEAM_USERNAME}`;
export const STEAM_FETCH_TIMEOUT_MS = 8000;
const STEAM_COVER_BASE_URL = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';
const STEAM_APP_ID_RE = /^\d{1,12}$/;

export interface FeaturedSteamGame {
  name: string;
  appId: string | null;
  isLive: boolean;
}

function validSteamAppId(raw: string | number | null | undefined): string | null {
  if (raw == null) return null;
  const text = typeof raw === 'number' ? (Number.isInteger(raw) && raw >= 0 ? String(raw) : '') : raw.trim();
  return STEAM_APP_ID_RE.test(text) ? text : null;
}

export function steamStoreUrl(appId: string | number | null | undefined): string | null {
  const id = validSteamAppId(appId);
  return id ? `https://store.steampowered.com/app/${id}` : null;
}

export function steamHeaderImageUrl(appId: string | number | null | undefined): string | null {
  const id = validSteamAppId(appId);
  return id ? `${STEAM_COVER_BASE_URL}/${id}/header.jpg` : null;
}

export function getFeaturedSteamGame(profile: SteamProfile): FeaturedSteamGame | null {
  const current = profile.current_game?.trim();
  if (current) {
    const directId = validSteamAppId(profile.current_game_id);
    const matched = directId
      ? null
      : profile.recent_games?.find((g) => g.name.trim().toLowerCase() === current.toLowerCase());
    return {
      name: current,
      appId: directId ?? (matched ? validSteamAppId(matched.app_id) : null),
      isLive: true
    };
  }
  const top = profile.recent_games?.[0];
  if (top) {
    return {
      name: top.name,
      appId: validSteamAppId(top.app_id),
      isLive: false
    };
  }
  return null;
}

export function getSegmentCount(hours: number, maxHours: number, totalSegments: number): number {
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(maxHours) ||
    hours <= 0 ||
    maxHours <= 0 ||
    totalSegments <= 0
  ) {
    return 0;
  }
  return Math.max(1, Math.min(totalSegments, Math.round((hours / maxHours) * totalSegments)));
}

export function safeHttpUrl(raw: string | null | undefined): string | null {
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

export function formatHours(hours: number): string | null {
  if (!Number.isFinite(hours) || hours < 0) return null;
  const rounded = Math.round(hours * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? rounded.toLocaleString('en-US')
    : rounded.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${formatted}h`;
}

export function isActiveSteamStatus(
  profile: Pick<SteamProfile, 'current_game' | 'status_code'>
): boolean {
  return Boolean(profile.current_game?.trim()) || profile.status_code > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRecentGames(raw: unknown): SteamRecentGame[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const games: SteamRecentGame[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const { app_id, name, playtime_2weeks_hours } = item;
    if (
      typeof app_id === 'number' &&
      Number.isFinite(app_id) &&
      typeof name === 'string' &&
      name.trim().length > 0 &&
      typeof playtime_2weeks_hours === 'number' &&
      Number.isFinite(playtime_2weeks_hours) &&
      playtime_2weeks_hours >= 0
    ) {
      games.push({ app_id, name, playtime_2weeks_hours });
    }
  }
  return games;
}

export function parseSteamProfile(payload: unknown): SteamProfile | null {
  if (!isRecord(payload)) return null;

  const {
    steam_id,
    username,
    display_name,
    profile_url,
    avatar_url,
    status,
    status_code,
    current_game,
    current_game_id,
    country,
    level,
    games_count,
    total_playtime_hours,
    recent_games,
    is_public,
    last_logoff,
    fetched_at
  } = payload;

  if (
    typeof steam_id !== 'string' ||
    typeof username !== 'string' ||
    typeof display_name !== 'string' ||
    typeof profile_url !== 'string' ||
    typeof avatar_url !== 'string' ||
    typeof status !== 'string' ||
    typeof status_code !== 'number' ||
    !Number.isFinite(status_code) ||
    typeof is_public !== 'boolean' ||
    typeof fetched_at !== 'string'
  ) {
    return null;
  }

  const profile: SteamProfile = {
    steam_id,
    username,
    display_name,
    profile_url,
    avatar_url,
    status,
    status_code,
    is_public,
    fetched_at
  };

  if (typeof current_game === 'string') profile.current_game = current_game;
  if (typeof current_game_id === 'string') profile.current_game_id = current_game_id;
  if (typeof country === 'string') profile.country = country;
  if (typeof level === 'number' && Number.isFinite(level)) profile.level = level;
  if (typeof games_count === 'number' && Number.isFinite(games_count)) {
    profile.games_count = games_count;
  }
  if (typeof total_playtime_hours === 'number' && Number.isFinite(total_playtime_hours)) {
    profile.total_playtime_hours = total_playtime_hours;
  }
  const parsedRecent = parseRecentGames(recent_games);
  if (parsedRecent !== undefined) profile.recent_games = parsedRecent;
  if (typeof last_logoff === 'string') profile.last_logoff = last_logoff;

  return profile;
}

export async function fetchSteamProfile(
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = STEAM_FETCH_TIMEOUT_MS
): Promise<SteamProfile> {
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort(signal?.reason);

  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(STEAM_ENDPOINT, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`SteamTag request failed with status ${res.status}`);
    }
    const payload: unknown = await res.json();
    const profile = parseSteamProfile(payload);
    if (!profile) {
      throw new Error('Invalid Steam profile payload');
    }
    return profile;
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onCallerAbort);
    }
  }
}
