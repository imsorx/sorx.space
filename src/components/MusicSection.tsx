import { createSignal, For, onCleanup, Show } from 'solid-js';
import musicData from '../data/music.json';
import {
  DEFAULT_PREVIEW_SECONDS,
  TOTAL_PROGRESS_SEGMENTS,
  attachAudioController,
  formatTime,
  getProgressSegments,
  getSeekTime,
  parseMusicTrack,
  type AudioController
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
  let controller: AudioController | undefined;
  let barRef: HTMLDivElement | undefined;

  const bindAudio = (el: HTMLAudioElement) => {
    controller?.dispose();
    audioRef = el;
    controller = attachAudioController(el, {
      onPlayingChange: setIsPlaying,
      onTimeChange: setCurrentTime,
      onDurationChange: setDuration,
      onErrorChange: setHasError
    });
  };

  onCleanup(() => {
    controller?.dispose();
    controller = undefined;
    audioRef = undefined;
  });

  const togglePlay = async () => {
    if (!hasAudio || !controller) return;
    await controller.togglePlay();
  };

  const seekToSegment = (segmentIndex: number) => {
    const el = audioRef;
    if (!hasAudio || !el || !controller || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const target = getSeekTime(segmentIndex, TOTAL_PROGRESS_SEGMENTS, el.duration);
    if (target === null) return;
    controller.seekTo(target);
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
    if (!hasAudio || !el || !controller || !Number.isFinite(el.duration) || el.duration <= 0) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = el.duration / TOTAL_PROGRESS_SEGMENTS;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(el.duration, el.currentTime + step)
        : Math.max(0, el.currentTime - step);
    controller.seekTo(next);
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
