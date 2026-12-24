import { createSignal, For, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import {
  STEAMTAG_BASE_URL,
  STEAM_FALLBACK_URL,
  fetchSteamProfile,
  formatHours,
  isActiveSteamStatus,
  safeHttpUrl
} from '../lib/steam';
import type { SteamProfile } from '../types';

type SteamState =
  | { kind: 'loading' }
  | { kind: 'loaded'; profile: SteamProfile }
  | { kind: 'error' };

export function SteamSection() {
  const [state, setState] = createSignal<SteamState>({ kind: 'loading' });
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

  const statusText = (profile: SteamProfile): string => {
    const game = profile.current_game?.trim();
    if (game) return `Playing ${game}`;
    return profile.status;
  };

  const profileHref = (profile: SteamProfile): string =>
    safeHttpUrl(profile.profile_url) ?? STEAM_FALLBACK_URL;

  const displayName = (profile: SteamProfile): string =>
    profile.display_name.trim() || profile.username;

  return (
    <section class="steam-section" aria-labelledby="steam-heading">
      <div class="section-tag" id="steam-heading">
        03 / Steam
      </div>

      <div class="steam-panel" aria-live="polite" tabIndex={-1} ref={panelRef}>
        <Switch>
          <Match when={state().kind === 'loading'}>
            <p class="steam-message">Loading Steam status...</p>
          </Match>

          <Match when={state().kind === 'error'}>
            <div class="steam-error">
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

          <Match when={state().kind === 'loaded' ? (state() as { kind: 'loaded'; profile: SteamProfile }).profile : undefined}>
            {(profile) => {
              const stats = () => statsFor(profile());
              const recent = () => profile().recent_games ?? [];
              const active = () => isActiveSteamStatus(profile());

              return (
                <div class="steam-content">
                  <div class="steam-head">
                    <a
                      class="steam-profile-link"
                      href={profileHref(profile())}
                      target="_blank"
                      rel="noopener"
                    >
                      {displayName(profile())} ↗
                    </a>
                    <Show when={profile().is_public}>
                      <span class="steam-status">
                        <span
                          class="steam-dot"
                          classList={{ 'steam-dot-active': active() }}
                          aria-hidden="true"
                        />
                        <span>{statusText(profile())}</span>
                      </span>
                    </Show>
                  </div>

                  <Show
                    when={profile().is_public}
                    fallback={<p class="steam-message">Profile is private on Steam.</p>}
                  >
                    <Show when={stats().length > 0}>
                      <div class="steam-stats">
                        <For each={stats()}>
                          {(stat, idx) => (
                            <>
                              <Show when={idx() > 0}>
                                <span class="impact-sep" aria-hidden="true">
                                  ·
                                </span>
                              </Show>
                              <span>{stat}</span>
                            </>
                          )}
                        </For>
                      </div>
                    </Show>

                    <div class="steam-recent">
                      <div class="steam-recent-label">Recent (2w)</div>
                      <Show
                        when={recent().length > 0}
                        fallback={
                          <p class="steam-message">No games played in the last 2 weeks.</p>
                        }
                      >
                        <ul class="steam-games-list">
                          <For each={recent()}>
                            {(game) => {
                              const hours = formatHours(game.playtime_2weeks_hours);
                              return (
                                <li class="steam-games-row">
                                  <span class="steam-game-name">{game.name}</span>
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
                </div>
              );
            }}
          </Match>
        </Switch>
      </div>

      <div class="steam-footer">
        <a
          class="steam-credit"
          href={STEAMTAG_BASE_URL}
          target="_blank"
          rel="noopener"
        >
          via SteamTag ↗
        </a>
      </div>
    </section>
  );
}
