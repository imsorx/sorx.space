import { createSignal, For, onCleanup, Show } from 'solid-js';
import musicData from '../data/music.json';
import {
  DEFAULT_PREVIEW_SECONDS,
  TOTAL_PROGRESS_SEGMENTS,
  attachAudioController,
  formatTime,
  getProgressSegments,
  getSeekTime,
  parseMusicTracks,
  type AudioController
} from '../lib/music';

const SEGMENT_INDICES = Array.from({ length: TOTAL_PROGRESS_SEGMENTS }, (_, i) => i);

export function MusicSection() {
  const tracks = parseMusicTracks(musicData);
  if (tracks.length === 0) return null;

  const [selectedIndex, setSelectedIndex] = createSignal(0);
  const [isPlaying, setIsPlaying] = createSignal(false);
  const [currentTime, setCurrentTime] = createSignal(0);
  const [duration, setDuration] = createSignal(
    tracks[0].duration_seconds ?? DEFAULT_PREVIEW_SECONDS
  );
  const [hasError, setHasError] = createSignal(false);
  const [artFailedUrl, setArtFailedUrl] = createSignal<string | null>(null);

  let audioRef: HTMLAudioElement | undefined;
  let controller: AudioController | undefined;
  let barRef: HTMLDivElement | undefined;

  const activeTrack = () => tracks[selectedIndex()] ?? tracks[0];
  const hasAudio = () => Boolean(activeTrack().preview_url);
  const spotifyUrl = () =>
    activeTrack().spotify_url ?? tracks.find((t) => t.spotify_url)?.spotify_url;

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
    if (!hasAudio() || !controller) return;
    await controller.togglePlay();
  };

  const selectTrack = async (index: number) => {
    const next = tracks[index];
    if (!next) return;

    if (index === selectedIndex()) {
      await togglePlay();
      return;
    }

    setSelectedIndex(index);
    setDuration(next.duration_seconds ?? DEFAULT_PREVIEW_SECONDS);
    controller?.switchSource(next.preview_url);

    if (next.preview_url) {
      await controller?.togglePlay();
    }
  };

  const seekToSegment = (segmentIndex: number) => {
    const el = audioRef;
    if (!hasAudio() || !el || !controller || !Number.isFinite(el.duration) || el.duration <= 0) return;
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
    if (!hasAudio() || !el || !controller || !Number.isFinite(el.duration) || el.duration <= 0) return;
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

  const artistLine = () => {
    const t = activeTrack();
    return t.album ? `${t.artist} · ${t.album}` : t.artist;
  };

  const artworkSrc = () => {
    const url = activeTrack().artwork_url;
    return url && url !== artFailedUrl() ? url : null;
  };

  return (
    <section class="music-section" aria-labelledby="music-heading">
      <div class="section-tag" id="music-heading">
        04 / On Repeat
      </div>

      <div class="music-panel">
        <audio preload="none" src={tracks[0].preview_url || undefined} ref={bindAudio} />

        <div class="music-row">
          <div class="music-cover" aria-hidden="true">
            <Show
              when={artworkSrc()}
              fallback={<span class="music-cover-glyph">30s</span>}
            >
              {(src) => (
                <img
                  class="music-cover-img"
                  src={src()}
                  alt=""
                  width="52"
                  height="52"
                  loading="lazy"
                  onError={() => setArtFailedUrl(src())}
                />
              )}
            </Show>
            <div class="music-cover-halftone" />
          </div>

          <div class="music-track-info">
            <span class="music-title">{activeTrack().title}</span>
            <span class="music-artist">{artistLine()}</span>
          </div>

          <button
            type="button"
            class="music-play-btn"
            classList={{ playing: isPlaying() }}
            disabled={!hasAudio()}
            aria-label={
              isPlaying()
                ? `Pause ${activeTrack().title}`
                : `Play 30s preview of ${activeTrack().title}`
            }
            onClick={() => void togglePlay()}
          >
            {isPlaying() ? 'Pause' : 'Play'}
          </button>
        </div>

        <div class="music-progress-row">
          <div
            class="music-seg-bar"
            classList={{ disabled: !hasAudio() }}
            role="slider"
            tabIndex={hasAudio() ? 0 : -1}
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

        <Show when={!hasAudio() || hasError()}>
          <p class="music-status" role="status" aria-live="polite">
            {!hasAudio() ? 'Preview unavailable' : 'Could not load preview.'}
          </p>
        </Show>

        <Show when={tracks.length > 1}>
          <ul class="music-list" aria-label="Latest tracks">
            <For each={tracks}>
              {(item, idx) => {
                const isActive = () => idx() === selectedIndex();
                return (
                  <li class="music-list-item">
                    <button
                      type="button"
                      class="music-track-btn"
                      classList={{ active: isActive() }}
                      aria-current={isActive() ? 'true' : undefined}
                      onClick={() => void selectTrack(idx())}
                    >
                      <span class="music-track-node" aria-hidden="true">
                        {isActive() ? '*' : '○'}
                      </span>
                      <span class="music-track-label">
                        <span class="music-track-name">{item.title}</span>
                        <span class="music-track-by">{item.artist}</span>
                      </span>
                    </button>
                  </li>
                );
              }}
            </For>
          </ul>
        </Show>
      </div>

      <Show when={spotifyUrl()}>
        {(url) => (
          <div class="music-footer">
            <a class="music-spotify-link" href={url()} target="_blank" rel="noopener">
              Open on Spotify ↗
            </a>
          </div>
        )}
      </Show>
    </section>
  );
}
