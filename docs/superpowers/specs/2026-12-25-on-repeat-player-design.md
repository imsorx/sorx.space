# On Repeat Mini Player Design (`04 / On Repeat`)

## Intent and Why

Add a quiet, click-to-play 30-second song preview player to the `Overview` tab of `sorx.space`, right below `03 / Steam`, so visitors can hear the latest track the owner has on repeat without leaving the portfolio or breaking the site's dark obsidian/amber `Geist Mono` aesthetic.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - Render a native `04 / On Repeat` section matching `sorx.space`'s `#07080d` obsidian, `#f5b942` amber, `Geist Mono`, and `1px` `--line` hairline grammar (with a 24-segment progress bar echoing `03 / Steam`).
  - Let visitors click Play/Pause to stream a 30-second preview via a standard HTML `<audio>` element (no autoplay).
  - Require zero API keys, zero backend, and zero third-party iframes.
  - Provide a local `src/data/music.json` file plus an opt-in `bun run sync:music` script (`scripts/sync-music.ts`, mirroring `scripts/sync-github.ts`) that fetches metadata, cover art, and preview URLs from the keyless iTunes Search/Lookup API.
  - Link directly to the track/playlist on Spotify (`Open on Spotify ↗`).
- **Non-Goals:**
  - Automatic live syncing with a Spotify playlist via OAuth/Web API (Spotify removed `preview_url` and requires auth).
  - Multi-track queue, shuffle, volume slider, or full-song playback.
  - Modifying `01 / Projects`, `02 / Timeline`, `03 / Steam`, or the `Setup` tab.
  - Persistent audio across tabs (music lives in `Overview` and pauses cleanly on unmount).
- **Anti-Goals:**
  - Autoplay on page load.
  - Third-party rounded/green iframe widgets that clash with the mono design.
  - Unbounded layout shift or broken-image icons when artwork or audio fails to load.

## Constraints

- Existing stack: SolidJS 1.9, Vite 6, TypeScript 5.7, Bun, vanilla CSS (`src/styles.css`).
- Dark-only palette (`#07080d`, `#f4f4f5`, `#aca69c`, `#938d83`, `#f5b942`, `#d9941e`, `#fff4cc`).
- External URLs (`spotify_url`, `artwork_url`, `preview_url`) validated as `http:` or `https:` via `safeHttpUrl`.
- Mobile (`<= 880px`) controls meet `44px` minimum tap targets and avoid horizontal overflow.
- Existing `:focus-visible` amber outline (`1px solid var(--accent)`) applied to new interactive controls.
- No new runtime dependencies.

## Approaches

1. **Native `sorx.space` mini player + local JSON / opt-in sync (picked):** HTML `<audio>` player styled natively in `Geist Mono` + obsidian/amber with a segmented progress bar. Preview stream and cover art come from the keyless iTunes Search/Lookup API via `scripts/sync-music.ts`. Zero iframe weight, zero CORS issues at runtime, instant render, cohesive visual fit. Trade-off: updating the track means running `bun run sync:music` (or editing `src/data/music.json`) and redeploying.
2. **Official Spotify compact embed (`theme=0`, `height="152"`):** Zero maintenance and auto-updates from the live Spotify playlist, but Spotify's rounded green/tinted iframe breaks the borderless mono look and loads a third-party iframe on every view.
3. **Native row + expandable Spotify embed on click:** Keeps initial load quiet and fast while staying synced to Spotify, but requires two clicks to play audio and still reveals the mismatched Spotify card when expanded.

**Selected:** Option 1 (native `sorx.space` mini player), picked by the owner after reviewing visual mockups of all three approaches.

## Design

### Data and Sync (`src/types.ts`, `src/data/music.json`, `scripts/sync-music.ts`)
- Add `MusicTrack` interface in `src/types.ts`: `title`, `artist`, `album?`, `artwork_url?`, `preview_url`, `spotify_url?`, `itunes_track_id?`, `duration_seconds?`.
- Store the current track in `src/data/music.json`.
- Add `"sync:music": "bun run scripts/sync-music.ts"` in `package.json` (builder call: mirror `scripts/sync-github.ts` so `sync` behavior stays familiar and optional).
- `scripts/sync-music.ts` accepts a search query argument (e.g. `bun run sync:music "Artist Song"`) and optional `--spotify <url>`, or refreshes the existing `itunes_track_id` via `https://itunes.apple.com/lookup?id=...` when run with no args. Validates URLs as `http:`/`https:`, writes formatted JSON to `src/data/music.json`, and keeps the existing file intact if the remote request fails.
- Builder call: do **not** call iTunes at runtime in the browser, avoiding inconsistent CORS headers and keeping initial render instant with no loading state.

### Component and UI (`src/components/MusicSection.tsx`, `src/styles.css`, `src/App.tsx`)
- Mount `<MusicSection />` directly below `<SteamSection />` in `src/App.tsx` (`Overview` tab only).
- Visual layout:
  - Tracked uppercase section tag: `04 / On Repeat` (`id="music-heading"`).
  - Borderless container with `1px solid var(--line)` top and bottom dividers.
  - Row: `52px × 52px` (`44px` on mobile) halftone amber-tinted cover art (`grayscale` + warm amber radial/halftone overlay, graceful `30s` mono fallback glyph if `artwork_url` is absent or fails to load), track eyebrow (`ON REPEAT` with amber dot), title, artist (and optional album), and native `<button type="button">` (`Play 30s` / `Pause`).
  - Progress row: 24-segment bar (`seg-bar`, echoing `03 / Steam`) + `tabular-nums` time readout (`0:00 / 0:30`). Clicking a segment seeks within the preview duration once metadata is loaded.
  - Footer row: subtle caption on the left (`30s preview`) and `Open on Spotify ↗` link on the right (only rendered when `spotify_url` passes `safeHttpUrl`).
- Playback & States:
  - Uses a single HTML `<audio preload="none">` element created/managed inside the component so no audio bytes are fetched until the visitor clicks Play.
  - States: idle (`Play 30s`), playing (`Pause`, amber-filled button, advancing segments), paused (preserves position), ended (resets to `0:00` and `Play 30s`), and error (`Could not load preview.` message with retry on next click and the Spotify link still available).
  - Cleans up audio (`pause()` and clears event listeners) in `onCleanup`.

### What's Left to the Builder
- Exact CSS spacing values aligned with `.steam-section` and `.dossier-section`.
- Initial track entry in `src/data/music.json` (placeholder or owner-provided song/Spotify link during implementation).
- Small pure helpers (e.g. `formatTime(seconds)`, URL validation reuse from `src/lib/steam.ts` or shared helper) and unit tests covering `formatTime`, segment calculation, and URL validation.
