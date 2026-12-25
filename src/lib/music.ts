import { safeHttpUrl } from './steam';
import type { MusicTrack } from '../types';

export const DEFAULT_PREVIEW_SECONDS = 30;
export const TOTAL_PROGRESS_SEGMENTS = 24;
export const MAX_MUSIC_TRACKS = 3;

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

export function parseMusicTracks(
  raw: unknown,
  maxTracks = MAX_MUSIC_TRACKS
): MusicTrack[] {
  if (maxTracks <= 0) return [];
  if (Array.isArray(raw)) {
    const tracks: MusicTrack[] = [];
    for (const item of raw) {
      const parsed = parseMusicTrack(item);
      if (parsed) {
        tracks.push(parsed);
        if (tracks.length >= maxTracks) break;
      }
    }
    return tracks;
  }
  const single = parseMusicTrack(raw);
  return single ? [single] : [];
}

export interface AudioElementLike {
  src?: string;
  currentTime: number;
  duration: number;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface AudioControllerCallbacks {
  onPlayingChange(playing: boolean): void;
  onTimeChange(time: number): void;
  onDurationChange(duration: number): void;
  onErrorChange(hasError: boolean): void;
}

export interface AudioController {
  togglePlay(): Promise<void>;
  switchSource(url: string): void;
  seekTo(time: number): void;
  dispose(): void;
}

export function attachAudioController(
  el: AudioElementLike,
  callbacks: AudioControllerCallbacks
): AudioController {
  let isPlaying = false;
  let isPending = false;
  let needsReload = false;
  let disposed = false;
  let playAttemptId = 0;

  const setPlaying = (next: boolean) => {
    isPlaying = next;
    callbacks.onPlayingChange(next);
  };

  const onLoadedMetadata = () => {
    if (!disposed && Number.isFinite(el.duration) && el.duration > 0) {
      callbacks.onDurationChange(el.duration);
    }
  };

  const onTimeUpdate = () => {
    if (!disposed && Number.isFinite(el.currentTime)) {
      callbacks.onTimeChange(el.currentTime);
    }
  };

  const onPlay = () => {
    if (!disposed) setPlaying(true);
  };

  const onPause = () => {
    if (!disposed) setPlaying(false);
  };

  const onEnded = () => {
    if (disposed) return;
    setPlaying(false);
    callbacks.onTimeChange(0);
  };

  const onError = () => {
    if (disposed) return;
    isPending = false;
    needsReload = true;
    setPlaying(false);
    callbacks.onErrorChange(true);
  };

  el.addEventListener('loadedmetadata', onLoadedMetadata);
  el.addEventListener('timeupdate', onTimeUpdate);
  el.addEventListener('play', onPlay);
  el.addEventListener('pause', onPause);
  el.addEventListener('ended', onEnded);
  el.addEventListener('error', onError);

  return {
    async togglePlay() {
      if (disposed || isPending) return;

      if (isPlaying) {
        el.pause();
        setPlaying(false);
        return;
      }

      callbacks.onErrorChange(false);
      if (needsReload) {
        el.load();
        callbacks.onTimeChange(0);
        needsReload = false;
      }

      const attemptId = ++playAttemptId;
      isPending = true;
      try {
        await el.play();
        if (disposed || attemptId !== playAttemptId) return;
        setPlaying(true);
      } catch {
        if (disposed || attemptId !== playAttemptId) return;
        needsReload = true;
        setPlaying(false);
        callbacks.onErrorChange(true);
      } finally {
        if (!disposed && attemptId === playAttemptId) {
          isPending = false;
        }
      }
    },
    switchSource(url: string) {
      if (disposed) return;
      playAttemptId += 1;
      isPending = false;
      needsReload = false;
      el.pause();
      setPlaying(false);
      callbacks.onErrorChange(false);
      callbacks.onTimeChange(0);
      el.src = url;
      if (url) {
        el.load();
      }
    },
    seekTo(time: number) {
      if (disposed || !Number.isFinite(time) || !Number.isFinite(el.duration) || el.duration <= 0) {
        return;
      }
      const clamped = Math.max(0, Math.min(el.duration, time));
      el.currentTime = clamped;
      callbacks.onTimeChange(clamped);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      isPending = false;
      el.pause();
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onError);
    }
  };
}
