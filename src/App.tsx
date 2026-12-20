import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { AmbientBg } from './components/AmbientBg';
import { OdinforceScene } from './components/OdinforceScene';
import { DossierSection } from './components/DossierSection';
import { ResourcesView } from './components/ResourcesView';
import { SetupSection } from './components/SetupSection';
import { TimelineSection } from './components/TimelineSection';
import projectsData from './data/projects.json';
import resourcesData from './data/resources.json';
import timelineData from './data/timeline.json';
import type { DossierEntry, RawTimelineEntry, ResourcesPayload } from './types';

type TabView = 'overview' | 'resources';

const projects = projectsData as DossierEntry[];
const resources = resourcesData as ResourcesPayload;
const timeline = timelineData as RawTimelineEntry[];

export default function App() {
  const initial = projects[0] ?? {
    title: '',
    state: 0,
    hud: 'STATE 01 // TORUS_CORE'
  };

  const getInitialTab = (): TabView =>
    window.location.hash === '#resources' ? 'resources' : 'overview';

  const [tab, setTab] = createSignal<TabView>(getInitialTab());
  const [activeTitle, setActiveTitle] = createSignal(initial.title);
  const [copied, setCopied] = createSignal(false);

  onMount(() => {
    const onHash = () => setTab(getInitialTab());
    window.addEventListener('hashchange', onHash);
    onCleanup(() => window.removeEventListener('hashchange', onHash));
  });

  const switchTab = (next: TabView) => {
    setTab(next);
    window.location.hash = next === 'resources' ? '#resources' : '';
  };

  const handleActivate = (entry: DossierEntry) => {
    setActiveTitle(entry.title);
  };

  const handleArtifact = (_state: number, _hud: string, title?: string) => {
    if (title) setActiveTitle(title);
  };

  const copyEmail = () => {
    navigator.clipboard?.writeText('hello@sorx.space');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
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
            <div class="status-line">
              <span class="status-dot" aria-hidden="true" />
              <span>Open to Sr roles</span>
            </div>
            <h1>
              Sourabh
              <br />
              Patel
            </h1>
            <p>
              Building high-throughput backend systems in Go, cloud infrastructure, and fast web
              apps.
            </p>
            <div class="impact-strip" aria-label="Career highlights">
              <span><strong>5+ yrs</strong> exp</span>
              <span class="impact-sep" aria-hidden="true">·</span>
              <span><strong>10M+</strong> daily txns</span>
              <span class="impact-sep" aria-hidden="true">·</span>
              <span><strong>60s → 3s</strong> queries</span>
            </div>
            <div class="stack-line" aria-label="Tech stack">
              <span>Go · PostgreSQL · Redis · Docker · AWS</span>
              <span>TypeScript · SolidJS</span>
            </div>
          </div>

          <OdinforceScene />

        <div class="links-bottom">
          <div class="links-group">
            <button
              type="button"
              classList={{ 'nav-active': tab() === 'overview' }}
              onClick={() => switchTab('overview')}
            >
              Overview
            </button>
            <button
              type="button"
              classList={{ 'nav-active': tab() === 'resources' }}
              onClick={() => switchTab('resources')}
            >
              Resources
            </button>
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
              {copied() ? 'Copied!' : 'Email'}
            </button>
          </div>
        </div>
      </aside>

      <main class="right-pane">
        <Show
          when={tab() === 'overview'}
          fallback={<ResourcesView categories={resources.bookmarks} onActivate={handleArtifact} />}
        >
          <DossierSection
            heading="01 / Projects"
            entries={projects}
            activeTitle={activeTitle()}
            defaultOpenIndex={0}
            onActivate={handleActivate}
          />

          <TimelineSection entries={timeline} />

          <SetupSection
            categories={resources.setup}
            startIndex={3}
            activeTitle={activeTitle()}
            onActivate={handleArtifact}
          />
        </Show>
      </main>
    </div>
    </>
  );
}
