# Steam Section Design (`03 / Steam`)

## Intent and Why

Add live Steam profile info for `imsorx` to the `sorx.space` homepage (`Overview` tab) powered by the owner's production SteamTag service (`https://steamtag.sorx.space`). This adds personal gaming context below the career sections and puts SteamTag to real use on the owner's own site.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - Fetch and render live Steam profile info (`status`, `current_game`, optional `level`, `games_count`, `total_playtime_hours`, and `recent_games`) from `https://steamtag.sorx.space/v1/imsorx?include=level,games,recent`.
  - Blend seamlessly into `sorx.space`'s obsidian (`#07080d`) and amber (`#f5b942`) `Geist Mono` design grammar (`section-tag`, `1px` `--line` dividers, borderless rows, `↗` on external links).
  - Support complete UI states: loading, loaded (public), empty/private, and error with a working `Retry` button.
- **Non-Goals:**
  - Modifying `01 / Projects` (`src/data/projects.json`) or `02 / Timeline`.
  - Adding a backend proxy, build-time static snapshot, or Steam API keys in `sorx.space`.
  - Embedding SteamTag's SVG badge image.
- **Anti-Goals:**
  - Visual clutter above the fold that competes with `Open to Sr. roles` and the hero block.
  - Fabricated fallback stats when fields are missing or the API fails.
  - Foreign card boxes or mismatched zinc/blue widget colors from SteamTag's default SVG theme.

## Constraints

- Existing stack: SolidJS 1.9, Vite 6, TypeScript 5.7, vanilla CSS (`src/styles.css`).
- Dark-only theme (`#07080d`, `#f4f4f5`, `#aca69c`, `#938d83`, `#f5b942`, `#fff4cc`).
- SteamTag endpoint returns CORS `Access-Control-Allow-Origin: *` and JSON matching `internal/steam/models.go` (`UserProfile`).
- `profile_url` from remote JSON must be validated as `http:` or `https:` before rendering as an `href` (matching `scripts/sync-github.ts`).
- `Overview` tab only; `Setup` tab remains unchanged.
- Mobile (`<= 880px`) controls must meet `44px` minimum tap targets and avoid horizontal overflow.

## Approaches

1. **Quiet live status line in the left pane (JSON):** Single line below `stack-line` showing current game or online status. Keeps the right pane minimal, but leaves no room for recent games or playtime.
2. **Native `03 / Steam` section at the bottom of `Overview` (JSON, picked):** Matches `01 / Projects` and `02 / Timeline` visually, shows full profile summary and recent games, preserves above-the-fold hiring hierarchy, and supports full loading/empty/error states natively.
3. **Embedded SteamTag SVG badge (`<img>`):** Fastest to wire up and showcases the SVG renderer directly, but SteamTag's `dark` theme (`#09090b` / `#27272a`) clashes subtly with `sorx.space`'s warm obsidian/amber dividers and gives weaker state/keyboard control.

**Selected:** Approach 2 (`03 / Steam` native JSON section), picked by the owner, using `https://steamtag.sorx.space` and vanity username `imsorx`.

## Design

### Data Fetching and Types
- Add `SteamRecentGame` and `SteamProfile` interfaces in `src/types.ts` matching SteamTag's `UserProfile` JSON payload (`steam_id`, `username`, `display_name`, `profile_url`, `avatar_url`, `status`, `status_code`, `current_game?`, `current_game_id?`, `country?`, `level?`, `games_count?`, `total_playtime_hours?`, `recent_games?`, `is_public`, `last_logoff?`, `fetched_at`).
- Endpoint constant: `https://steamtag.sorx.space/v1/imsorx?include=level,games,recent` with header `Accept: application/json`.
- Fallback Steam profile URL (used if API fails before returning `profile_url`): `https://steamcommunity.com/id/imsorx`.
- Request timeout: `8000ms` via `AbortController`, aborted automatically on component cleanup.
- Safe URL helper (`safeHttpUrl`) restricts external `href` values to `http:` or `https:`.
- Ignore stale responses if a retry fires while a previous request is settling (cancel previous `AbortController` before starting a new fetch).

### Layout and Visual Grammar (`src/components/SteamSection.tsx`)
- **Design Read:** Personal portfolio section for developers and recruiters, extending `sorx.space`'s existing obsidian/amber `Geist Mono` visual language, dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.
- **Owner-decided:** Native `03 / Steam` section at the bottom of `Overview`, `https://steamtag.sorx.space`, username `imsorx`.
- **Builder calls (checkable):**
  - Keep it **typographic (no avatar image)** so it stays aligned with `01 / Projects` and `02 / Timeline` and avoids external image flicker or broken-image states.
  - Keep the attribution line `via SteamTag ↗` linking to `https://steamtag.sorx.space` at the bottom of the section.
  - Show a small amber dot (reusing the existing `status-dot` visual motif) only when the user is in-game (`Boolean(current_game)`) or `status_code > 0`; keep it dim/neutral when offline.
  - Render numeric summary items only when present (`level != null`, `games_count != null`, `total_playtime_hours != null`), formatted concisely (e.g., `Lvl 24`, `142 games`, `412.5h total`).
  - Format recent playtime hours with 1 decimal when `< 10` or fractional, or whole number when exact (e.g. `18.4h`, `6h`).
  - Do not cache to `localStorage`; fetch fresh when `Overview` mounts (SteamTag handles server-side caching).

### States
1. **Loading:** Bordered container with reserved `min-height` (to avoid layout shift) displaying `Loading Steam status...`.
2. **Loaded (public):**
   - Header row: display name (`display_name` falling back to `username`) as an external link (`↗`) to validated `profile_url`, status line (`Playing {current_game}` when `current_game` is set, otherwise `status`), and compact stats row when any optional field is present.
   - `Recent (2w)` sub-list: game name on the left, `{hours}h` (`tabular-nums`) on the right. If `recent_games` is empty or omitted, render `No games played in the last 2 weeks.`.
3. **Loaded (private, `is_public === false`):**
   - Header row with profile link and `Profile is private on Steam.`.
4. **Error / Timeout / Non-2xx / Invalid JSON:**
   - Message: `Could not load Steam status.`
   - Controls: native `<button type="button">` labeled `Retry` (triggers a real re-fetch) and fallback link `Open Steam profile ↗` pointing to `https://steamcommunity.com/id/imsorx`.

### Accessibility and Responsiveness
- Uses `<section class="steam-section" aria-labelledby="steam-heading">`, `aria-live="polite"` on the status container so loading/error transitions are announced.
- Native `<a>` and `<button>` elements with `cursor: pointer`, existing `:focus-visible` amber outline (`1px solid var(--accent)`), distinct hover/active states, and `min-height: 44px` on `<= 880px`.
- Row text wraps cleanly on narrow screens (`min-width: 0`, `overflow-wrap: anywhere` where needed) with no horizontal overflow.

### Why Decisions Were Made (R-31)
- **Color (`#f5b942` / `--line`):** Reuses the existing site palette so the new section reads as native content, not an embed.
- **Typography (`Geist Mono` + tracked `03 / Steam` tag):** Matches `01 / Projects` and `02 / Timeline`.
- **Borderless `1px` rules instead of a card box:** Preserves the site's editorial dossier rhythm.
- **No avatar:** Maintains typographic consistency and eliminates external raster image failure modes.
- **Tabular numerals on hours:** Keeps right-aligned playtime values vertically aligned.

## What's Left to the Builder
- Exact CSS spacing values aligned with `.dossier-list` and `.timeline-section`.
- Optional tiny `formatHours(hours: number)` helper inside `SteamSection.tsx`.
- Whether to pass `STEAM_USERNAME` and `STEAMTAG_BASE_URL` as constants at the top of `SteamSection.tsx` (sufficient; no env vars needed for a public portfolio handle).
