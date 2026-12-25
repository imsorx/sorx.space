import { createSignal, For, onCleanup, Show } from 'solid-js';
import musicData from '../data/music.json';
import {
  DEFAULT_PREVIEW_SECONDS,
  TOTAL_PROGRESS_SEGMENTS,
  formatTime,
  getProgressSegments,
  getSeekTime,
  parseMusicTrack
} from '../lib/music';

const SEGMENT_INDICES = Array.from({ length: TOTAL_PROGRESS_SEGMENTS }, (_, i) => i);

export function MusicSection() {
  const track = parseMusicTrack(musicData);
  if (!track) return null;

  const hasAudio = Boolean(track.preview_url);
  const initialDuration = track.duration_seconds ?? DEFAULT_PREVIEW_SECONDS;

  const [isPlaying, setIsPlaying] = createSignal(false);
  const [currentTime, setCurrentTime] = createSignal(0);
  const [duration, setDuration] = createSignal(initialDuration);
  const [hasError, setHasError] = createSignal(false);
  const [artFailed, setArtFailed] = createSignal(false);

  let audioRef: HTMLAudioElement | undefined;
  let barRef: HTMLDivElement | undefined;
  let needsReload = false;

  const onLoadedMetadata = () => {
    const el = audioRef;
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      setDuration(el.duration);
    }
  };

  const onTimeUpdate = () => {
    const el = audioRef;
    if (el && Number.isFinite(el.currentTime)) {
      setCurrentTime(el.currentTime);
    }
  };

  const onEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const onAudioError = () => {
    setIsPlaying(false);
    setHasError(true);
    needsReload = true;
  };

  const bindAudio = (el: HTMLAudioElement) => {
    audioRef = el;
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onAudioError);
  };

  onCleanup(() => {
    const el = audioRef;
    if (!el) return;
    el.pause();
    el.removeEventListener('loadedmetadata', onLoadedMetadata);
    el.removeEventListener('timeupdate', onTimeUpdate);
    el.removeEventListener('ended', onEnded);
    el.removeEventListener('error', onAudioError);
    audioRef = undefined;
  });

  const togglePlay = async () => {
    const el = audioRef;
    if (!hasAudio || !el) return;

    if (isPlaying()) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    setHasError(false);
    if (needsReload) {
      el.load();
      needsReload = false;
    }

    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setHasError(true);
      needsReload = true;
    }
  };

  const seekToSegment = (segmentIndex: number) => {
    const el = audioRef;
    if (!hasAudio || !el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const target = getSeekTime(segmentIndex, TOTAL_PROGRESS_SEGMENTS, el.duration);
    if (target === null) return;
    el.currentTime = target;
    setCurrentTime(target);
  };

  const onBarClick = (event: MouseEvent) => {
    const bar = barRef;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(0.9999, (event.clientX - rect.left) / rect.width));
    const idx = Math.floor(ratio * TOTAL_PROGRESS_SEGMENTS);
    seekToSegment(idx);
  };

  const onBarKeyDown = (event: KeyboardEvent) => {
    const el = audioRef;
    if (!hasAudio || !el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = el.duration / TOTAL_PROGRESS_SEGMENTS;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(el.duration, el.currentTime + step)
        : Math.max(0, el.currentTime - step);
    el.currentTime = next;
    setCurrentTime(next);
  };

  const filledSegments = () =>
    getProgressSegments(currentTime(), duration(), TOTAL_PROGRESS_SEGMENTS);

  const artistLine = () => (track.album ? `${track.artist} · ${track.album}` : track.artist);

  return (
    <section class="music-section" aria-labelledby="music-heading">
      <div class="section-tag" id="music-heading">
        04 / On Repeat
      </div>

      <div class="music-panel">
        <Show when={hasAudio}>
          <audio preload="none" src={track.preview_url} ref={bindAudio} />
        </Show>

        <div class="music-row">
          <div class="music-cover" aria-hidden="true">
            <Show
              when={track.artwork_url && !artFailed()}
              fallback={<span class="music-cover-glyph">30s</span>}
            >
              <img
                class="music-cover-img"
                src={track.artwork_url}
                alt=""
                width="52"
                height="52"
                loading="lazy"
                onError={() => setArtFailed(true)}
              />
            </Show>
            <div class="music-cover-halftone" />
          </div>

          <div class="music-track-info">
            <span class="music-eyebrow">
              <span class="music-dot" classList={{ 'music-dot-playing': isPlaying() }} aria-hidden="true" />
              <span>On Repeat</span>
            </span>
            <span class="music-title">{track.title}</span>
            <span class="music-artist">{artistLine()}</span>
          </div>

          <button
            type="button"
            class="music-play-btn"
            classList={{ playing: isPlaying() }}
            disabled={!hasAudio}
            aria-label={isPlaying() ? `Pause ${track.title}` : `Play 30s preview of ${track.title}`}
            onClick={() => void togglePlay()}
          >
            {isPlaying() ? 'Pause' : 'Play 30s'}
          </button>
        </div>

        <div class="music-progress-row">
          <div
            class="music-seg-bar"
            classList={{ disabled: !hasAudio }}
            role="slider"
            tabIndex={hasAudio ? 0 : -1}
            aria-label="Preview progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration())}
            aria-valuenow={Math.round(currentTime())}
            ref={barRef}
            onClick={onBarClick}
            onKeyDown={onBarKeyDown}
          >
            <For each={SEGMENT_INDICES}>
              {(idx) => {
                const filled = () => idx < filledSegments();
                const isCursor = () => isPlaying() && idx === filledSegments();
                return (
                  <span
                    class="music-seg-cell"
                    classList={{
                      filled: filled(),
                      cursor: isCursor()
                    }}
                    aria-hidden="true"
                  />
                );
              }}
            </For>
          </div>

          <span class="music-time">
            {formatTime(currentTime())} / {formatTime(duration())}
          </span>
        </div>

        <Show when={!hasAudio || hasError()}>
          <p class="music-status" role="status" aria-live="polite">
            {!hasAudio ? 'Preview unavailable' : 'Could not load preview.'}
          </p>
        </Show>
      </div>

      <div class="music-footer">
        <span>30s preview</span>
        <Show when={track.spotify_url}>
          {(url) => (
            <a class="music-spotify-link" href={url()} target="_blank" rel="noopener">
              Open on Spotify ↗
            </a>
          )}
        </Show>
      </div>
    </section>
  );
}
