import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { AmbientBg } from './components/AmbientBg';
import { OdinforceScene } from './components/OdinforceScene';
import { DossierSection } from './components/DossierSection';
import { MusicSection } from './components/MusicSection';
import { SetupSection } from './components/SetupSection';
import { SteamSection } from './components/SteamSection';
import { TimelineSection } from './components/TimelineSection';
import projectsData from './data/projects.json';
import setupData from './data/setup.json';
import timelineData from './data/timeline.json';
import type { DossierEntry, RawTimelineEntry, SetupCategory } from './types';

type TabView = 'overview' | 'setup';

const projects = projectsData as DossierEntry[];
const setup = setupData as SetupCategory[];
const timeline = timelineData as RawTimelineEntry[];

export default function App() {
  const getInitialTab = (): TabView =>
    window.location.hash === '#setup' ? 'setup' : 'overview';

  const [tab, setTab] = createSignal<TabView>(getInitialTab());
  const [activeTitle, setActiveTitle] = createSignal('');
  const [copyStatus, setCopyStatus] = createSignal<'idle' | 'copied' | 'failed'>('idle');
  let copyTimer: number | undefined;

  onMount(() => {
    const onLocationChange = () => setTab(getInitialTab());
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    onCleanup(() => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
      if (copyTimer !== undefined) window.clearTimeout(copyTimer);
    });
  });

  const switchTab = (next: TabView) => {
    if (tab() === next) return;
    setTab(next);
    const nextUrl =
      next === 'setup'
        ? `${window.location.pathname}${window.location.search}#setup`
        : `${window.location.pathname}${window.location.search}`;
    window.history.pushState(null, '', nextUrl);
  };

  const handleActivate = (entry: DossierEntry) => {
    setActiveTitle(entry.title);
  };

  const copyEmail = async () => {
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText('hello@sorx.space');
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
    copyTimer = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimer = undefined;
    }, 1500);
  };

  const emailLabel = () => {
    const s = copyStatus();
    if (s === 'copied') return 'Copied';
    if (s === 'failed') return 'Copy failed';
    return 'Email';
  };

  return (
    <>
      <AmbientBg />
      <div class="split">
        <aside class="left-pane">
          <div class="meta-top">
            <span>SORX.SPACE // REV 3</span>
            <span>@IMSORX</span>
          </div>

          <div class="hero-block">
            <div class="hero-main">
              <div class="status-line">
                <span class="status-dot" aria-hidden="true" />
                <span>Open to Sr. roles</span>
              </div>
              <h1>
                Sourabh{' '}
                <br />
                Patel
              </h1>
            </div>
            <div class="hero-aside">
              <p>
                Building Go backend systems, cloud infrastructure, and web apps.
              </p>
              <div class="impact-strip" aria-label="Career highlights">
                <span><strong>5+ yrs</strong> exp</span>
                <span class="impact-sep" aria-hidden="true">·</span>
                <span><strong>10M+</strong> daily txns</span>
                <span class="impact-sep" aria-hidden="true">·</span>
                <span><strong>60s → 3s</strong> SQL queries</span>
              </div>
              <div class="stack-line" aria-label="Tech stack">
                <span>Go · PostgreSQL · Redis · Docker · AWS</span>
                <span>TypeScript · SolidJS</span>
              </div>
            </div>
          </div>

          <OdinforceScene />

          <div class="links-bottom">
            <nav class="links-group links-nav" aria-label="Primary">
              <button
                type="button"
                classList={{ 'nav-active': tab() === 'overview' }}
                aria-current={tab() === 'overview' ? 'page' : undefined}
                onClick={() => switchTab('overview')}
              >
                Overview
              </button>
              <button
                type="button"
                classList={{ 'nav-active': tab() === 'setup' }}
                aria-current={tab() === 'setup' ? 'page' : undefined}
                onClick={() => switchTab('setup')}
              >
                Setup
              </button>
            </nav>
            <div class="links-group links-external">
              <a href="https://github.com/imsorx" target="_blank" rel="noopener">
                GitHub ↗
              </a>
              <a href="https://in.linkedin.com/in/imsorx" target="_blank" rel="noopener">
                LinkedIn ↗
              </a>
              <a href="https://blog.sorx.space" target="_blank" rel="noopener">
                Blog ↗
              </a>
              <button type="button" onClick={copyEmail}>
                {emailLabel()}
              </button>
            </div>
          </div>
        </aside>

        <main class="right-pane">
          <Show
            when={tab() === 'overview'}
            fallback={
              <SetupSection
                categories={setup}
                startIndex={1}
                activeTitle={activeTitle()}
                onActivate={setActiveTitle}
              />
            }
          >
            <DossierSection
              heading="01 / Projects"
              entries={projects.slice(0, 3)}
              activeTitle={activeTitle()}
              moreLink={{
                label: 'More on GitHub ↗',
                url: 'https://github.com/imsorx?tab=repositories'
              }}
              onActivate={handleActivate}
            />

            <TimelineSection entries={timeline} />

            <SteamSection />

            <MusicSection />
          </Show>
        </main>
      </div>
    </>
  );
}
