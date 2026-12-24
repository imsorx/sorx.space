# Steam Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a native `03 / Steam` section to the `Overview` tab fetching live Steam profile info for `imsorx` from `https://steamtag.sorx.space`.

**Architecture:** Extract pure SteamTag URL validation, response parsing, formatting, and timeout-aware fetching into `src/lib/steam.ts` (tested directly with `bun test` in `tests/steam.test.ts`). Render the section in `src/components/SteamSection.tsx` using SolidJS signals, an `AbortController` that cancels in-flight requests on retry/cleanup, and CSS matching `sorx.space`'s existing obsidian/amber `Geist Mono` dossier rules in `src/styles.css`, mounted below `<TimelineSection />` in `src/App.tsx`.

**Tech Stack:** SolidJS 1.9, TypeScript 5.7, Vite 6, vanilla CSS, Bun (`bun test` for unit tests, zero new dependencies).

**Spec:** [2026-12-24-steam-section-design.md](../specs/2026-12-24-steam-section-design.md)

## Global Constraints

- Endpoint: `https://steamtag.sorx.space/v1/imsorx?include=level,games,recent` with header `Accept: application/json`.
- Fallback Steam profile URL: `https://steamcommunity.com/id/imsorx`.
- Request timeout: `8000ms` via `AbortController`; abort on cleanup and before a new retry request.
- Zero new npm dependencies; no backend proxy, build-time snapshot, API key, or `localStorage` cache.
- Dark-only theme tokens only (`#07080d`, `#f4f4f5`, `#aca69c`, `#938d83`, `#f5b942`, `#fff4cc`, `--line`).
- Typographic only (no avatar image), `via SteamTag ↗` link to `https://steamtag.sorx.space`, no em dash (`—`) in UI copy.
- Validate `profile_url` with `safeHttpUrl` (`http:` or `https:` only) before rendering as `href`.
- All mobile interactive elements (`<= 880px`) must have `min-height: 44px` and zero horizontal overflow.

## Review Focus

1. Non-object, `null`, array, or structurally incomplete JSON from SteamTag (missing `username`/`status` strings or `is_public` boolean) -> `parseSteamProfile` returns `null` and UI renders the error state instead of throwing or rendering `undefined`.
2. Unsafe `profile_url` (`javascript:`, `data:`, malformed URL) -> `safeHttpUrl` returns `null` and component falls back to `https://steamcommunity.com/id/imsorx`.
3. Rapid `Retry` click while an earlier request is still in flight -> previous `AbortController` is aborted and stale settlement cannot overwrite the active request's state.
4. Valid `0` values for optional numeric fields (`level: 0`, `games_count: 0`, `total_playtime_hours: 0`) -> rendered accurately (nullish check `!= null`, never truthiness) while `undefined`/`null` are omitted.
5. Non-finite or negative `hours` values -> `formatHours` returns `null` or clamps cleanly instead of rendering `NaNh` or `Infinityh`.

---

### Task 1: Steam Types, Helpers, and Fetcher

**Files:**
- Modify: `src/types.ts`
- Create: `src/lib/steam.ts`
- Create: `tests/steam.test.ts`

**Interfaces:**
- Produces in `src/types.ts`:
  - `SteamRecentGame`: `{ app_id: number; name: string; playtime_2weeks_hours: number }`
  - `SteamProfile`: `{ steam_id: string; username: string; display_name: string; profile_url: string; avatar_url: string; status: string; status_code: number; current_game?: string; current_game_id?: string; country?: string; level?: number; games_count?: number; total_playtime_hours?: number; recent_games?: SteamRecentGame[]; is_public: boolean; last_logoff?: string; fetched_at: string }`
- Produces in `src/lib/steam.ts`:
  - Constants: `STEAMTAG_BASE_URL = 'https://steamtag.sorx.space'`, `STEAM_USERNAME = 'imsorx'`, `STEAM_ENDPOINT = 'https://steamtag.sorx.space/v1/imsorx?include=level,games,recent'`, `STEAM_FALLBACK_URL = 'https://steamcommunity.com/id/imsorx'`, `STEAM_FETCH_TIMEOUT_MS = 8000`
  - `safeHttpUrl(raw: string | null | undefined): string | null`
  - `formatHours(hours: number): string | null`
  - `isActiveSteamStatus(profile: Pick<SteamProfile, 'current_game' | 'status_code'>): boolean`
  - `parseSteamProfile(payload: unknown): SteamProfile | null`
  - `fetchSteamProfile(signal?: AbortSignal, fetchImpl?: typeof fetch, timeoutMs?: number): Promise<SteamProfile>`

- [ ] **Step 1: Add `SteamRecentGame` and `SteamProfile` interfaces to `src/types.ts`**

Append both interfaces matching the exact JSON field names in SteamTag's `internal/steam/models.go` (`steam_id`, `username`, `display_name`, `profile_url`, `avatar_url`, `status`, `status_code`, optional `current_game`, `current_game_id`, `country`, `level`, `games_count`, `total_playtime_hours`, `recent_games`, `last_logoff`, plus `is_public` and `fetched_at`).

- [ ] **Step 2: Write failing unit tests in `tests/steam.test.ts`**

Cover:
- `safeHttpUrl`: accepts `https://` and `http://`, trims whitespace, rejects `javascript:alert(1)`, `data:text/html,hi`, empty strings, and invalid URLs.
- `formatHours`: formats `6` as `'6h'`, `18.4` as `'18.4h'`, `18.44` as `'18.4h'`, `0` as `'0h'`, and returns `null` for `NaN`, `Infinity`, and `-1`.
- `isActiveSteamStatus`: returns `true` when `current_game` is non-empty or `status_code > 0`; returns `false` when `status_code === 0` and no `current_game`.
- `parseSteamProfile`: accepts a complete public profile and a minimal private profile (`is_public: false`); keeps `0` values for `level`, `games_count`, `total_playtime_hours`; filters out malformed `recent_games` entries; rejects `null`, arrays, strings, and objects missing required `username`/`status`/`is_public`.
- `fetchSteamProfile`: sends `Accept: application/json` to `STEAM_ENDPOINT`, resolves with parsed `SteamProfile`, throws on non-2xx status, throws on malformed JSON, throws on structurally invalid payload, and aborts cleanly when timeout expires or caller `signal` aborts.

- [ ] **Step 3: Run `bun test` to verify tests fail**

Run: `bun test`
Expected: FAIL (cannot resolve `../src/lib/steam`).

- [ ] **Step 4: Implement `src/lib/steam.ts`**

Implement the constants and exported functions with minimal strict TypeScript logic:
- `safeHttpUrl`: parse via `new URL(trimmed)` and allow only `https:` or `http:` (matching `scripts/sync-github.ts`).
- `formatHours`: return `null` when `!Number.isFinite(hours) || hours < 0`; round to 1 decimal place (`Math.round(hours * 10) / 10`); omit `.0` on whole numbers.
- `isActiveSteamStatus`: `Boolean(profile.current_game?.trim()) || profile.status_code > 0`.
- `parseSteamProfile`: validate plain object with string `steam_id`, `username`, `display_name`, `profile_url`, `avatar_url`, `status`, `fetched_at`, finite number `status_code`, and boolean `is_public`; pass through optional string/number fields only when type matches (keeping `0` values); keep only valid `recent_games` items (`finite app_id`, non-empty string `name`, finite non-negative `playtime_2weeks_hours`).
- `fetchSteamProfile`: create an internal `AbortController`, link caller `signal` if passed (cleaning up the listener in `finally`), schedule timeout `setTimeout(() => controller.abort(), timeoutMs)`, call `fetchImpl(STEAM_ENDPOINT, { headers: { Accept: 'application/json' }, signal: controller.signal })`, reject on `!res.ok`, parse JSON and validate with `parseSteamProfile`.

- [ ] **Step 5: Run `bun test` and `bun run typecheck`**

Run: `bun test && bun run typecheck`
Expected: All tests in `tests/steam.test.ts` PASS; `tsc` exits 0 with no errors.

- [ ] **Step 6: Commit Task 1**

```bash
git add src/types.ts src/lib/steam.ts tests/steam.test.ts
git commit -m "feat: add SteamTag types, parser, and fetcher"
```

---

### Task 2: `SteamSection` Component, Styles, and Homepage Wiring

**Files:**
- Create: `src/components/SteamSection.tsx`
- Modify: `src/styles.css`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes from `src/lib/steam.ts`: `STEAMTAG_BASE_URL`, `STEAM_FALLBACK_URL`, `fetchSteamProfile`, `formatHours`, `isActiveSteamStatus`, `safeHttpUrl`
- Consumes from `src/types.ts`: `SteamProfile`
- Produces: `export function SteamSection(): JSX.Element`

- [ ] **Step 1: Create `src/components/SteamSection.tsx`**

Implement a SolidJS component with:
- State union: `{ kind: 'loading' } | { kind: 'loaded'; profile: SteamProfile } | { kind: 'error' }`.
- Request tracking: keep `activeController: AbortController | null` and monotonically increasing `requestId` so `load()` aborts any prior request, resets state to `{ kind: 'loading' }`, and only commits `loaded`/`error` when `id === requestId`. Call `load()` inside `onMount` and abort in `onCleanup`.
- Semantics: `<section class="steam-section" aria-labelledby="steam-heading">`, `<div class="section-tag" id="steam-heading">03 / Steam</div>`, and `<div class="steam-panel" aria-live="polite">`.
- **Loading state:** renders `Loading Steam status...` inside `.steam-panel` with reserved `min-height`.
- **Error state:** renders `Could not load Steam status.`, a native `<button type="button" class="steam-retry" onClick={load}>Retry</button>`, and `<a href={STEAM_FALLBACK_URL} target="_blank" rel="noopener">Open Steam profile ↗</a>`.
- **Loaded (private, `!profile.is_public`):** header row with display name (`profile.display_name || profile.username`) linked to `safeHttpUrl(profile.profile_url) ?? STEAM_FALLBACK_URL` (`↗`) and `Profile is private on Steam.`.
- **Loaded (public):**
  - Header row: display name link (`↗`) + status indicator dot (`.steam-dot`, `.steam-dot-active` when `isActiveSteamStatus(profile)`) and status text (`Playing ${profile.current_game}` when `current_game` is non-empty, else `profile.status`).
  - Optional stats strip: build array from present fields only (`profile.level != null` -> `Lvl ${profile.level}`, `profile.games_count != null` -> `${profile.games_count} games`, `profile.total_playtime_hours != null` with `formatHours` -> `${formatted} total`), separated by `·`. Omit the strip when empty.
  - `Recent (2w)` list: render each `game` row with `game.name` on the left and `formatHours(game.playtime_2weeks_hours)` (`tabular-nums`) on the right. When `recent_games` is empty/absent, render `No games played in the last 2 weeks.`.
- Footer attribution inside `<section>`: subtle link `<a class="steam-credit" href={STEAMTAG_BASE_URL} target="_blank" rel="noopener">via SteamTag ↗</a>` (shown in all states).

- [ ] **Step 2: Add `.steam-section` styles to `src/styles.css`**

Follow existing CSS tokens and patterns:
- Reuse `--line`, `--text`, `--muted`, `--dim`, `--accent`, `--accent-hot`.
- Match `.dossier-list` and `.timeline-section` top/bottom `1px solid var(--line)` dividers and spacing (`margin-bottom: 52px`).
- Reserve `min-height: 112px` on `.steam-panel` to avoid layout shift while loading.
- `.steam-dot` mirrors `.status-dot` (6px circle); dim (`var(--dim)`, no glow) when offline, amber (`var(--accent)` with existing subtle shadow) when active.
- `.steam-games-row` aligns game name (`min-width: 0; overflow-wrap: anywhere`) and right-aligned hours (`font-variant-numeric: tabular-nums; white-space: nowrap`).
- Add `.steam-profile-link:focus-visible`, `.steam-retry:focus-visible`, `.steam-fallback-link:focus-visible`, and `.steam-credit:focus-visible` to the existing `outline: 1px solid var(--accent); outline-offset: 4px;` rule.
- Inside `@media (max-width: 880px)`, give `.steam-profile-link`, `.steam-retry`, `.steam-fallback-link`, and `.steam-credit` `min-height: 44px; display: inline-flex; align-items: center;`.
- Add `cursor: pointer` on `.steam-retry` and distinct hover/active color states matching `.links-bottom`.

- [ ] **Step 3: Render `<SteamSection />` in `src/App.tsx`**

Import `SteamSection` from `./components/SteamSection` and render `<SteamSection />` inside `<Show when={tab() === 'overview'}>` right after `<TimelineSection entries={timeline} />`.

- [ ] **Step 4: Run automated checks (`bun test`, `bun run typecheck`, `bun run build`)**

Run: `bun test && bun run typecheck && bun run build`
Expected: All tests pass, `tsc` exits 0, `vite build` succeeds cleanly.

- [ ] **Step 5: Verify rendered behavior and run antislop Delivery Gate**

Verify via local `vite preview` (or note any headless/network limitation honestly):
- Loading state displays with reserved height.
- Loaded public state (real or mocked in browser), private/empty state, and error + `Retry` state work.
- Tab navigation reaches profile link, `Retry` button, fallback link, and `via SteamTag ↗` with visible amber outline.
- Check mobile viewport (`<= 880px`) for zero horizontal overflow and `44px` tap targets.
- Check zero em dashes (`—`) in added copy/files.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/components/SteamSection.tsx src/styles.css src/App.tsx docs/superpowers/specs/2026-12-24-steam-section-design.md docs/superpowers/plans/2026-12-24-steam-section.md
git commit -m "feat: add 03 / Steam section powered by SteamTag"
```
