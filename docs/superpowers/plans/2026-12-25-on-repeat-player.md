# On Repeat Mini Player Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a native `04 / On Repeat` 30-second audio preview mini player below `03 / Steam` on `sorx.space`'s `Overview` tab, backed by `src/data/music.json` and an opt-in `bun run sync:music` script using the keyless iTunes Search/Lookup API.

**Architecture:** Track metadata and preview URL live in `src/data/music.json`, typed as `MusicTrack` in `src/types.ts`, and refreshed opt-in via `scripts/sync-music.ts` (mirroring `scripts/sync-github.ts`, keeping `tsconfig.scripts.json` unchanged). Pure playback/parsing helpers live in `src/lib/music.ts` (reusing `safeHttpUrl` from `src/lib/steam.ts`), consumed by `src/components/MusicSection.tsx`, which owns a single `<audio preload="none">` element and renders in `src/App.tsx` directly below `<SteamSection />` with styles added to `src/styles.css`.

**Tech Stack:** SolidJS 1.9, Vite 6, TypeScript 5.7, Bun (`bun test`, `Bun.file`, `Bun.write`), vanilla CSS (`src/styles.css`).

**Spec:** [docs/superpowers/specs/2026-12-25-on-repeat-player-design.md](../specs/2026-12-25-on-repeat-player-design.md)

## Global Constraints

- Dark-only palette (`#07080d`, `#f4f4f5`, `#aca69c`, `#938d83`, `#f5b942`, `#d9941e`, `#fff4cc`) and `Geist Mono` typography.
- No new runtime dependencies; no API keys, backend, or third-party iframes.
- No autoplay on page load; `<audio preload="none">` so no audio bytes load until Play is clicked.
- Do not modify `01 / Projects`, `02 / Timeline`, `03 / Steam`, or the `Setup` tab.
- Validate all external URLs (`spotify_url`, `artwork_url`, `preview_url`) as `http:` or `https:` before rendering or playing.
- Mobile (`<= 880px`) controls meet `44px` minimum tap targets with no horizontal overflow.
- Existing `:focus-visible` amber outline (`1px solid var(--accent)`) applies to all new interactive controls.
- Keep `tsconfig.scripts.json` unchanged (`scripts/` imports only `src/types.ts` and built-ins).

## Review Focus

- Missing, empty, or unsafe `preview_url` (e.g. `javascript:` or `""`) in `src/data/music.json` -> disable Play, show `Preview unavailable` cleanly, and keep `Open on Spotify ↗` visible when valid.
- Audio playback error or rejected `audio.play()` promise (network offline, stale iTunes URL, browser interruption) -> show `Could not load preview.`, reset button to `Play 30s`, allow retrying on next click without crashing.
- Seeking before metadata loads or when `duration` is `0` / `NaN` / `Infinity` -> ignore seek gracefully and fall back to `duration_seconds ?? 30` only for display readout.
- Very long unbroken track title or artist name on narrow viewports (`<= 880px`) -> truncate/wrap cleanly with `min-width: 0` and no horizontal overflow.
- Switching from `Overview` to `Setup` mid-playback -> `onCleanup` pauses audio and removes all event listeners so no sound leaks or dangling callbacks remain.

---

### File Structure

- **Modify `src/types.ts`**: add `MusicTrack` interface.
- **Create `src/lib/music.ts`**: pure helpers (`formatTime`, `getProgressSegments`, `getSeekTime`, `parseMusicTrack`).
- **Create `src/data/music.json`**: local track data file (seeded cleanly; updated via `bun run sync:music`).
- **Create `scripts/sync-music.ts`**: opt-in CLI script exporting testable `parseSyncArgs` and `parseItunesResult`, guarded by `if (import.meta.main)`.
- **Modify `package.json`**: add `"sync:music": "bun run scripts/sync-music.ts"`.
- **Create `src/components/MusicSection.tsx`**: SolidJS component owning `<audio preload="none">`, states, seekable 24-segment bar, and cleanup.
- **Modify `src/App.tsx`**: import and mount `<MusicSection />` below `<SteamSection />` in `Overview`.
- **Modify `src/styles.css`**: add `.music-*` styles, `:focus-visible` selectors, and `<= 880px` mobile rules.
- **Create `tests/music.test.ts`**: unit tests for `src/lib/music.ts` and `scripts/sync-music.ts`.
- **Create `tests/music-styles.test.ts`**: CSS safeguard tests mirroring `tests/steam-styles.test.ts`.

---

### Task 1: Add `MusicTrack` type and `src/lib/music.ts` helpers

**Files:**
- Modify: `src/types.ts`
- Create: `src/lib/music.ts`
- Test: `tests/music.test.ts`

**Interfaces:**
- Consumes: `safeHttpUrl(raw: string | null | undefined): string | null` from `src/lib/steam.ts`.
- Produces:
  - `MusicTrack` interface in `src/types.ts` with fields: `title: string`, `artist: string`, `album?: string`, `artwork_url?: string`, `preview_url: string`, `spotify_url?: string`, `itunes_track_id?: number`, `duration_seconds?: number`.
  - `DEFAULT_PREVIEW_SECONDS = 30` in `src/lib/music.ts`.
  - `TOTAL_PROGRESS_SEGMENTS = 24` in `src/lib/music.ts`.
  - `formatTime(seconds: number): string` in `src/lib/music.ts`.
  - `getProgressSegments(currentTime: number, duration: number, totalSegments: number): number` in `src/lib/music.ts`.
  - `getSeekTime(segmentIndex: number, totalSegments: number, duration: number): number | null` in `src/lib/music.ts`.
  - `parseMusicTrack(raw: unknown): MusicTrack | null` in `src/lib/music.ts`.

- [ ] **Step 1: Write the failing test in `tests/music.test.ts`**

Add tests covering:
- `formatTime`: `0` -> `'0:00'`, `8.7` -> `'0:08'`, `30` -> `'0:30'`, `65` -> `'1:05'`, negative/`NaN`/`Infinity` -> `'0:00'`.
- `getProgressSegments`: `0` -> `0`, `15` of `30` with `24` -> `12`, `30` of `30` -> `24`, overflow `40` of `30` -> `24`, `duration <= 0` or `NaN` -> `0`.
- `getSeekTime`: segment `0` of `24` over `30s` -> `0`, segment `12` of `24` over `30s` -> `15`, segment `23` of `24` over `30s` -> `(23 / 24) * 30`, out-of-range segment or `duration <= 0` / `NaN` -> `null`.
- `parseMusicTrack`:
  - complete valid track preserves all fields.
  - empty `preview_url` or unsafe `preview_url: 'javascript:alert(1)'` normalizes `preview_url` to `''` (so UI renders `Preview unavailable` rather than crashing).
  - unsafe `spotify_url` or `artwork_url` is omitted rather than passed through.
  - invalid non-object / missing `title` / missing `artist` returns `null`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/music.test.ts`
Expected: FAIL because `src/lib/music.ts` does not exist yet.

- [ ] **Step 3: Add `MusicTrack` to `src/types.ts` and implement `src/lib/music.ts`**

- Append `export interface MusicTrack { ... }` to `src/types.ts`.
- Create `src/lib/music.ts` exporting `DEFAULT_PREVIEW_SECONDS`, `TOTAL_PROGRESS_SEGMENTS`, `formatTime`, `getProgressSegments`, `getSeekTime`, and `parseMusicTrack`.
- In `parseMusicTrack`: validate `title` and `artist` as non-empty trimmed strings; normalize `preview_url`, `artwork_url`, and `spotify_url` through `safeHttpUrl` (`preview_url` becomes `''` if invalid/empty; optional URLs are omitted if invalid/empty); keep `itunes_track_id` and `duration_seconds` only when finite positive numbers.
- In `formatTime`: floor clamped non-negative finite seconds (`Math.floor`), format as `m:ss` with 2-digit seconds.
- In `getProgressSegments`: clamp to `[0, totalSegments]`, using `Math.round((currentTime / duration) * totalSegments)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/music.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/types.ts src/lib/music.ts tests/music.test.ts
git commit -m "feat: add MusicTrack type and music player helpers"
```

---

### Task 2: Add `scripts/sync-music.ts`, `src/data/music.json`, and `sync:music` script

**Files:**
- Create: `scripts/sync-music.ts`
- Create: `src/data/music.json`
- Modify: `package.json`
- Test: `tests/music.test.ts`

**Interfaces:**
- Consumes: `MusicTrack` from `src/types.ts`.
- Produces:
  - `SyncArgs` (`{ query: string | null; spotifyUrl: string | null }`) and `parseSyncArgs(argv: string[]): SyncArgs` in `scripts/sync-music.ts`.
  - `parseItunesResult(payload: unknown, spotifyUrl?: string | null): MusicTrack | null` in `scripts/sync-music.ts`.
  - `"sync:music": "bun run scripts/sync-music.ts"` in `package.json`.
  - Valid initial `src/data/music.json` conforming to `MusicTrack` (placeholder with empty `preview_url` if offline; owner runs `bun run sync:music "<artist song>" --spotify "<url>"` to populate).

- [ ] **Step 1: Write the failing tests for `parseSyncArgs` and `parseItunesResult` in `tests/music.test.ts`**

Add tests covering:
- `parseSyncArgs(['M83', 'Midnight', 'City'])` -> `{ query: 'M83 Midnight City', spotifyUrl: null }`.
- `parseSyncArgs(['M83 Midnight City', '--spotify', 'https://open.spotify.com/track/123'])` -> `{ query: 'M83 Midnight City', spotifyUrl: 'https://open.spotify.com/track/123' }`.
- `parseSyncArgs(['--spotify', 'https://open.spotify.com/playlist/abc'])` -> `{ query: null, spotifyUrl: 'https://open.spotify.com/playlist/abc' }`.
- `parseSyncArgs([])` -> `{ query: null, spotifyUrl: null }`.
- `parseItunesResult` maps a valid iTunes `{ results: [{ trackId, trackName, artistName, collectionName, artworkUrl100, previewUrl }] }` payload into a `MusicTrack` with `artwork_url` upgraded from `100x100bb` to `300x300bb` (keeping `http:`/`https:` validation) and `duration_seconds: 30`.
- `parseItunesResult` preserves valid `spotifyUrl` and omits unsafe `spotifyUrl` (e.g. `javascript:`).
- `parseItunesResult` returns `null` for empty `results`, missing `previewUrl`, unsafe `previewUrl`, or malformed JSON shapes.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/music.test.ts`
Expected: FAIL because `scripts/sync-music.ts` does not exist yet.

- [ ] **Step 3: Implement `scripts/sync-music.ts`, seed `src/data/music.json`, and update `package.json`**

- Implement local `safeHttpUrl` helper inside `scripts/sync-music.ts` (matching `scripts/sync-github.ts` so `tsconfig.scripts.json` stays untouched).
- Export `parseSyncArgs` and `parseItunesResult`.
- Wrap CLI execution in `if (import.meta.main) { await syncMusic(); }`:
  - If `query` is provided, fetch `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=1`.
  - Else read existing `src/data/music.json`; if it has a valid `itunes_track_id`, fetch `https://itunes.apple.com/lookup?id=${id}`. Otherwise log usage (`Usage: bun run sync:music "<artist song>" [--spotify "<url>"]`) and leave `music.json` intact.
  - Preserve existing `spotify_url` when `--spotify` is omitted during refresh.
  - On fetch/JSON/validation failure, log a clear `[sync:music]` message and leave `src/data/music.json` unchanged (mirroring `scripts/sync-github.ts`).
  - On success, write formatted JSON (`JSON.stringify(track, null, 2) + '\n'`) via `Bun.write`.
- Create `src/data/music.json`:
  ```json
  {
    "title": "Set your track",
    "artist": "Run bun run sync:music \"Artist Song\"",
    "preview_url": "",
    "duration_seconds": 30
  }
  ```
- Add `"sync:music": "bun run scripts/sync-music.ts"` under `"scripts"` in `package.json`.

- [ ] **Step 4: Run tests and typecheck**

Run: `bun test tests/music.test.ts && bun run typecheck`
Expected: PASS with zero TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add scripts/sync-music.ts src/data/music.json package.json tests/music.test.ts
git commit -m "feat: add opt-in sync:music script and initial music.json"
```

---

### Task 3: Build `MusicSection`, wire into `App.tsx`, and add styles + CSS safeguards

**Files:**
- Create: `src/components/MusicSection.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `tests/music-styles.test.ts`

**Interfaces:**
- Consumes: `music.json`, `MusicTrack` from `src/types.ts`, `DEFAULT_PREVIEW_SECONDS`, `TOTAL_PROGRESS_SEGMENTS`, `formatTime`, `getProgressSegments`, `getSeekTime`, `parseMusicTrack` from `src/lib/music.ts`.
- Produces: `MusicSection` component mounted directly below `<SteamSection />` inside `Overview` in `src/App.tsx`.

- [ ] **Step 1: Write the failing CSS safeguard test in `tests/music-styles.test.ts`**

Mirror `tests/steam-styles.test.ts` and assert:
- `.music-track-info` sets `min-width: 0;` and `.music-title` / `.music-artist` handle overflow cleanly.
- `:focus-visible` rule includes `.music-play-btn`, `.music-seg-bar`, and `.music-spotify-link`.
- `@media (max-width: 880px)` gives `.music-play-btn` and `.music-spotify-link` `min-height: 44px`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/music-styles.test.ts`
Expected: FAIL because `.music-*` styles do not exist yet.

- [ ] **Step 3: Implement `src/components/MusicSection.tsx`, mount in `src/App.tsx`, and add styles in `src/styles.css`**

In `src/components/MusicSection.tsx`:
- Parse `musicData` with `parseMusicTrack`; if `null`, render nothing.
- Track signals: `isPlaying`, `currentTime`, `duration` (initialized from `track.duration_seconds ?? DEFAULT_PREVIEW_SECONDS`), `hasError`, `artFailed`, and `hasAudio = Boolean(track.preview_url)`.
- Manage a single `audio: HTMLAudioElement | undefined` created lazily on first Play click (or `<audio preload="none">` ref inside the component with `src={track.preview_url || undefined}`) so zero audio bytes load before interaction.
- Wire listeners: `loadedmetadata` (update `duration` if finite & `> 0`), `timeupdate` (update `currentTime`), `ended` (set `isPlaying(false)`, `currentTime(0)`), `error` (set `isPlaying(false)`, `hasError(true)`).
- On Play/Pause click:
  - If `!hasAudio`, do nothing (button is `disabled`).
  - If playing, call `audio.pause()` and set `isPlaying(false)`.
  - If paused/idle/error, clear `hasError`, call `audio.load()` if recovering from error, `await audio.play()`, set `isPlaying(true)`; on rejection set `isPlaying(false)` and `hasError(true)`.
- Segment seeking: clicking the 24-segment bar calculates segment index from pointer `clientX` relative to bar `getBoundingClientRect()`, computes `getSeekTime(idx, TOTAL_PROGRESS_SEGMENTS, audio.duration)`, and updates `audio.currentTime` and `currentTime` signal only when `audio.duration` is finite and `> 0` (also support keyboard ArrowLeft/ArrowRight on `role="slider"` with `aria-label="Preview progress"`, `aria-valuemin={0}`, `aria-valuemax`, `aria-valuenow`).
- `onCleanup`: pause audio and remove listeners.
- Visual structure matching the approved spec/mockup:
  - `<section class="music-section" aria-labelledby="music-heading">`
  - `<div class="section-tag" id="music-heading">04 / On Repeat</div>`
  - `.music-panel` (`border-top` & `border-bottom: 1px solid var(--line)`)
  - `.music-row`: `52px × 52px` `.music-cover` (grayscale + amber halftone overlay, fallback `30s` glyph if `!artwork_url || artFailed()`), `.music-track-info` (`.music-eyebrow` with amber `.music-dot` + `On Repeat`, `.music-title`, `.music-artist` with optional ` · ${album}`), native `<button type="button" class="music-play-btn">` (`Play 30s` / `Pause`).
  - `.music-progress-row`: `.music-seg-bar` (24 `.music-seg-cell` elements, `.filled` and `.cursor` while playing) + `.music-time` (`tabular-nums`, `0:00 / 0:30`).
  - Conditional inline status line (`role="status"` / `aria-live="polite"`) when `!hasAudio` (`Preview unavailable`) or `hasError()` (`Could not load preview.`).
  - `.music-footer`: `30s preview` on left, `Open on Spotify ↗` (`target="_blank" rel="noopener"`) on right only when `track.spotify_url` is present.

In `src/App.tsx`:
- Import `MusicSection` and render `<MusicSection />` directly below `<SteamSection />` inside `<Show when={tab() === 'overview'}>`.

In `src/styles.css`:
- Add `.music-play-btn:focus-visible`, `.music-seg-bar:focus-visible`, and `.music-spotify-link:focus-visible` to the shared focus rule.
- Add `.music-*` styles matching the obsidian/amber palette and `1px solid var(--line)` dividers.
- Under `@media (max-width: 880px)`: `44px × 44px` cover art, full-width `Play 30s` button with `min-height: 44px`, and `.music-spotify-link` with `min-height: 44px`.

- [ ] **Step 4: Run all tests, typecheck, and production build**

Run: `bun test && bun run typecheck && bun run build`
Expected: All tests PASS, typecheck exits 0, Vite build succeeds cleanly.

- [ ] **Step 5: Commit**

```bash
git add src/components/MusicSection.tsx src/App.tsx src/styles.css tests/music-styles.test.ts
git commit -m "feat: add 04 / On Repeat mini player section"
```

---

### Task 4: Document `sync:music` briefly and run final verification

**Files:**
- Modify: `README.md` (add one line mentioning `MusicSection.tsx` and `bun run sync:music`)

**Interfaces:**
- Consumes: completed implementation from Tasks 1–3.
- Produces: accurate README entry matching existing `sync` docs.

- [ ] **Step 1: Update `README.md`**

Add:
- `bun run sync:music "Artist Song" --spotify "<url>"` under Development (mirroring the `bun run sync` comment).
- `- src/components/MusicSection.tsx: Native 30-second audio preview mini player (04 / On Repeat)` under Structure.

- [ ] **Step 2: Run full verification and check `git status` / `git diff --stat`**

Run: `bun test && bun run typecheck && bun run build && git status -s`
Expected: All tests PASS, typecheck exits 0, build succeeds, working tree clean except intended README edit (and `.superpowers/` untouched/untracked).

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: document sync:music and MusicSection"
```
