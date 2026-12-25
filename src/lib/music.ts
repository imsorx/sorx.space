import { safeHttpUrl } from './steam';
import type { MusicTrack } from '../types';

export const DEFAULT_PREVIEW_SECONDS = 30;
export const TOTAL_PROGRESS_SEGMENTS = 24;

export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getProgressSegments(
  currentTime: number,
  duration: number,
  totalSegments: number
): number {
  if (
    !Number.isFinite(currentTime) ||
    !Number.isFinite(duration) ||
    !Number.isFinite(totalSegments) ||
    currentTime <= 0 ||
    duration <= 0 ||
    totalSegments <= 0
  ) {
    return 0;
  }
  const ratio = Math.min(1, currentTime / duration);
  return Math.max(0, Math.min(totalSegments, Math.round(ratio * totalSegments)));
}

export function getSeekTime(
  segmentIndex: number,
  totalSegments: number,
  duration: number
): number | null {
  if (
    !Number.isFinite(segmentIndex) ||
    !Number.isFinite(totalSegments) ||
    !Number.isFinite(duration) ||
    totalSegments <= 0 ||
    duration <= 0 ||
    segmentIndex < 0 ||
    segmentIndex >= totalSegments
  ) {
    return null;
  }
  return (segmentIndex / totalSegments) * duration;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseMusicTrack(raw: unknown): MusicTrack | null {
  if (!isRecord(raw)) return null;

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const artist = typeof raw.artist === 'string' ? raw.artist.trim() : '';
  if (!title || !artist) return null;

  const previewUrl =
    typeof raw.preview_url === 'string' ? (safeHttpUrl(raw.preview_url) ?? '') : '';

  const track: MusicTrack = {
    title,
    artist,
    preview_url: previewUrl
  };

  if (typeof raw.album === 'string') {
    const album = raw.album.trim();
    if (album) track.album = album;
  }

  if (typeof raw.artwork_url === 'string') {
    const artwork = safeHttpUrl(raw.artwork_url);
    if (artwork) track.artwork_url = artwork;
  }

  if (typeof raw.spotify_url === 'string') {
    const spotify = safeHttpUrl(raw.spotify_url);
    if (spotify) track.spotify_url = spotify;
  }

  if (
    typeof raw.itunes_track_id === 'number' &&
    Number.isFinite(raw.itunes_track_id) &&
    raw.itunes_track_id > 0
  ) {
    track.itunes_track_id = raw.itunes_track_id;
  }

  if (
    typeof raw.duration_seconds === 'number' &&
    Number.isFinite(raw.duration_seconds) &&
    raw.duration_seconds > 0
  ) {
    track.duration_seconds = raw.duration_seconds;
  }

  return track;
}
