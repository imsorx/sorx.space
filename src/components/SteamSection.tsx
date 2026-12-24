import { createSignal, For, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import {
  STEAMTAG_BASE_URL,
  STEAM_FALLBACK_URL,
  fetchSteamProfile,
  formatHours,
  getFeaturedSteamGame,
  getSegmentCount,
  isActiveSteamStatus,
  safeHttpUrl,
  steamHeaderImageUrl,
  steamStoreUrl
} from '../lib/steam';
import type { SteamProfile } from '../types';

type SteamState =
  | { kind: 'loading' }
  | { kind: 'loaded'; profile: SteamProfile }
  | { kind: 'error' };

const TOTAL_SEGMENTS = 16;
const SEGMENT_INDICES = Array.from({ length: TOTAL_SEGMENTS }, (_, i) => i);

export function SteamSection() {
  const [state, setState] = createSignal<SteamState>({ kind: 'loading' });
  const [bannerFailedUrl, setBannerFailedUrl] = createSignal<string | null>(null);
  let activeController: AbortController | null = null;
  let requestId = 0;
  let panelRef: HTMLDivElement | undefined;
  let retryBtnRef: HTMLButtonElement | undefined;

  const load = async (fromUserRetry = false) => {
    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    const id = ++requestId;
    setState({ kind: 'loading' });
    setBannerFailedUrl(null);
    if (fromUserRetry) {
      panelRef?.focus();
    }

    try {
      const profile = await fetchSteamProfile(controller.signal);
      if (id !== requestId) return;
      setState({ kind: 'loaded', profile });
    } catch {
      if (id !== requestId) return;
      setState({ kind: 'error' });
      if (fromUserRetry) {
        retryBtnRef?.focus();
      }
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
    }
  };

  onMount(() => {
    void load();
  });

  onCleanup(() => {
    requestId += 1;
    activeController?.abort();
    activeController = null;
  });

  const statsFor = (profile: SteamProfile): string[] => {
    const stats: string[] = [];
    if (profile.level != null) {
      stats.push(`Lvl ${profile.level}`);
    }
    if (profile.games_count != null) {
      const noun = profile.games_count === 1 ? 'game' : 'games';
      stats.push(`${profile.games_count} ${noun}`);
    }
    if (profile.total_playtime_hours != null) {
      const formatted = formatHours(profile.total_playtime_hours);
      if (formatted) {
        stats.push(`${formatted} total`);
      }
    }
    return stats;
  };

  const eyebrowLabel = (profile: SteamProfile, hasFeatured: boolean): string => {
    if (profile.current_game?.trim()) return 'Live on Steam';
    if (hasFeatured) return `${profile.status} · Last played`;
    return profile.status;
  };

  const profileHref = (profile: SteamProfile): string =>
    safeHttpUrl(profile.profile_url) ?? STEAM_FALLBACK_URL;

  const displayName = (profile: SteamProfile): string =>
    profile.display_name.trim() || profile.username;

  const loadedProfile = (): SteamProfile | undefined => {
    const current = state();
    return current.kind === 'loaded' ? current.profile : undefined;
  };

  return (
    <section class="steam-section" aria-labelledby="steam-heading">
      <div class="section-tag" id="steam-heading">
        03 / Steam
      </div>

      <div class="steam-panel" aria-live="polite" tabIndex={-1} ref={panelRef}>
        <Switch>
          <Match when={state().kind === 'loading'}>
            <div class="steam-state-pad">
              <p class="steam-message">Loading Steam status...</p>
            </div>
          </Match>

          <Match when={state().kind === 'error'}>
            <div class="steam-state-pad steam-error">
              <p class="steam-message">Could not load Steam status.</p>
              <div class="steam-actions">
                <button
                  type="button"
                  class="steam-retry"
                  ref={retryBtnRef}
                  onClick={() => void load(true)}
                >
                  Retry
                </button>
                <a
                  class="steam-fallback-link"
                  href={STEAM_FALLBACK_URL}
                  target="_blank"
                  rel="noopener"
                >
                  Open Steam profile ↗
                </a>
              </div>
            </div>
          </Match>

          <Match when={loadedProfile()}>
            {(profile) => {
              const stats = () => statsFor(profile());
              const recent = () => profile().recent_games ?? [];
              const featured = () => (profile().is_public ? getFeaturedSteamGame(profile()) : null);
              const active = () => isActiveSteamStatus(profile());
              const bannerUrl = () => {
                const f = featured();
                const url = f?.appId ? steamHeaderImageUrl(f.appId) : null;
                return url && url !== bannerFailedUrl() ? url : null;
              };
              const featuredHref = () => {
                const f = featured();
                return (f?.appId ? steamStoreUrl(f.appId) : null) ?? profileHref(profile());
              };
              const maxHours = () =>
                recent().reduce((max, g) => Math.max(max, g.playtime_2weeks_hours), 0);
              const total2w = () =>
                recent().reduce((sum, g) => sum + g.playtime_2weeks_hours, 0);

              return (
                <Show
                  when={profile().is_public}
                  fallback={
                    <div class="steam-state-pad steam-content">
                      <a
                        class="steam-profile-link"
                        href={profileHref(profile())}
                        target="_blank"
                        rel="noopener"
                      >
                        {displayName(profile())} ↗
                      </a>
                      <p class="steam-message">Profile is private on Steam.</p>
                    </div>
                  }
                >
                  <div class="steam-banner">
                    <Show when={bannerUrl()}>
                      {(src) => (
                        <div class="steam-banner-bg" aria-hidden="true">
                          <img
                            class="steam-banner-img"
                            src={src()}
                            alt=""
                            width="460"
                            height="215"
                            loading="lazy"
                            onError={() => setBannerFailedUrl(src())}
                          />
                          <div class="steam-halftone" />
                        </div>
                      )}
                    </Show>

                    <div class="steam-banner-fg">
                      <span class="steam-status" classList={{ 'steam-status-live': active() }}>
                        <span
                          class="steam-dot"
                          classList={{ 'steam-dot-active': active() }}
                          aria-hidden="true"
                        />
                        <span>{eyebrowLabel(profile(), Boolean(featured()))}</span>
                      </span>

                      <Show when={featured()}>
                        {(game) => (
                          <a
                            class="steam-featured-title"
                            href={featuredHref()}
                            target="_blank"
                            rel="noopener"
                          >
                            {game().name} ↗
                          </a>
                        )}
                      </Show>

                      <div class="steam-meta">
                        <a
                          class="steam-profile-link"
                          href={profileHref(profile())}
                          target="_blank"
                          rel="noopener"
                        >
                          {displayName(profile())} ↗
                        </a>
                        <For each={stats()}>
                          {(stat) => (
                            <>
                              <span class="impact-sep" aria-hidden="true">
                                ·
                              </span>
                              <span>{stat}</span>
                            </>
                          )}
                        </For>
                      </div>
                    </div>
                  </div>

                  <div class="steam-recent">
                    <div class="steam-recent-head">
                      <span>Recent (2w)</span>
                      <Show when={recent().length > 0 && formatHours(total2w())}>
                        {(total) => <span class="steam-recent-total">{total()} played</span>}
                      </Show>
                    </div>

                    <Show
                      when={recent().length > 0}
                      fallback={
                        <p class="steam-message">No games played in the last 2 weeks.</p>
                      }
                    >
                      <ul class="steam-games-list">
                        <For each={recent()}>
                          {(game) => {
                            const f = featured();
                            const isLiveRow =
                              Boolean(f?.isLive) &&
                              ((f?.appId != null && String(game.app_id) === f.appId) ||
                                (f?.appId == null &&
                                  game.name.trim().toLowerCase() === f?.name.toLowerCase()));
                            const filled = getSegmentCount(
                              game.playtime_2weeks_hours,
                              maxHours(),
                              TOTAL_SEGMENTS
                            );
                            const hours = formatHours(game.playtime_2weeks_hours);
                            const href = steamStoreUrl(game.app_id);

                            return (
                              <li class="steam-games-row" classList={{ 'is-live': isLiveRow }}>
                                <span class="steam-node-col" aria-hidden="true">
                                  <span class="steam-node">{isLiveRow ? '*' : '○'}</span>
                                </span>
                                <Show
                                  when={href}
                                  fallback={<span class="steam-game-name">{game.name}</span>}
                                >
                                  {(url) => (
                                    <a
                                      class="steam-game-link"
                                      href={url()}
                                      target="_blank"
                                      rel="noopener"
                                    >
                                      {game.name} ↗
                                    </a>
                                  )}
                                </Show>
                                <span class="steam-seg-bar" aria-hidden="true">
                                  <For each={SEGMENT_INDICES}>
                                    {(idx) => (
                                      <span
                                        class="steam-seg-cell"
                                        classList={{
                                          filled: idx < filled && !isLiveRow,
                                          'filled-live': idx < filled && isLiveRow
                                        }}
                                      />
                                    )}
                                  </For>
                                </span>
                                <Show when={hours}>
                                  <span class="steam-game-hours">{hours}</span>
                                </Show>
                              </li>
                            );
                          }}
                        </For>
                      </ul>
                    </Show>
                  </div>
                </Show>
              );
            }}
          </Match>
        </Switch>
      </div>

      <div class="steam-footer">
        <a class="steam-credit" href={STEAMTAG_BASE_URL} target="_blank" rel="noopener">
          via SteamTag ↗
        </a>
      </div>
    </section>
  );
}
