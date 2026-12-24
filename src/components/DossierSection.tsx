import { createSignal, For, Match, Show, Switch } from 'solid-js';
import { safeHttpUrl } from '../lib/steam';
import type { DossierEntry, DossierLink } from '../types';

interface DossierSectionProps {
  heading: string;
  entries: DossierEntry[];
  activeTitle: string;
  defaultOpenIndex?: number;
  moreLink?: DossierLink;
  onActivate: (entry: DossierEntry) => void;
}

const LANG_NAMES: Record<string, string> = {
  TS: 'TypeScript',
  JS: 'JavaScript',
  GO: 'Go',
  PY: 'Python',
  RS: 'Rust',
  MD: 'Markdown',
  SH: 'Shell'
};

function splitMeta(meta: string): { lang: string | null; rest: string } {
  if (!meta) return { lang: null, rest: '' };
  const parts = meta.split('·').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return { lang: null, rest: '' };
  const firstUpper = parts[0].toUpperCase();
  if (firstUpper in LANG_NAMES) {
    return { lang: firstUpper, rest: parts.slice(1).join(' · ') };
  }
  return { lang: null, rest: parts.join(' · ') };
}

function LangIcon(props: { code: string }) {
  const name = () => LANG_NAMES[props.code] ?? props.code;

  return (
    <span class="lang-icon" role="img" aria-label={name()} title={name()}>
      <Switch fallback={<span>{props.code}</span>}>
        <Match when={props.code === 'TS'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <text x="13" y="12.5" text-anchor="middle" fill="currentColor" font-family="'Geist Mono', monospace" font-size="9.5" font-weight="700" letter-spacing="0.02em">TS</text>
          </svg>
        </Match>
        <Match when={props.code === 'JS'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <text x="13" y="12.5" text-anchor="middle" fill="currentColor" font-family="'Geist Mono', monospace" font-size="9.5" font-weight="700" letter-spacing="0.02em">JS</text>
          </svg>
        </Match>
        <Match when={props.code === 'GO'}>
          <svg width="28" height="18" viewBox="0 0 28 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="26.5" height="16.5" rx="8.25" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <text x="14" y="12.5" text-anchor="middle" fill="currentColor" font-family="'Geist Mono', monospace" font-size="9.5" font-weight="700" letter-spacing="0.03em">GO</text>
          </svg>
        </Match>
        <Match when={props.code === 'PY'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <text x="13" y="12.5" text-anchor="middle" fill="currentColor" font-family="'Geist Mono', monospace" font-size="9.5" font-weight="700">PY</text>
          </svg>
        </Match>
        <Match when={props.code === 'RS'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <text x="13" y="12.5" text-anchor="middle" fill="currentColor" font-family="'Geist Mono', monospace" font-size="9.5" font-weight="700">RS</text>
          </svg>
        </Match>
        <Match when={props.code === 'MD'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <path d="M5.2 12.6V5.4L8.7 9.4L12.2 5.4V12.6M18.4 5.4V12.2M15.8 9.6L18.4 12.2L21 9.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </Match>
        <Match when={props.code === 'SH'}>
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <rect x="0.75" y="0.75" width="24.5" height="16.5" rx="2.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.6" />
            <path d="M6.4 6L10 9L6.4 12M12.6 12.2H18.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </Match>
      </Switch>
    </span>
  );
}

export function DossierSection(props: DossierSectionProps) {
  const [openIndices, setOpenIndices] = createSignal<Set<number>>(
    new Set(props.defaultOpenIndex !== undefined ? [props.defaultOpenIndex] : [])
  );

  const toggleOpen = (idx: number, entry: DossierEntry) => {
    setOpenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
    props.onActivate(entry);
  };

  const safeMoreLink = () => {
    const url = safeHttpUrl(props.moreLink?.url);
    return url && props.moreLink ? { label: props.moreLink.label, url } : null;
  };

  return (
    <section class="dossier-section">
      <div class="section-tag">{props.heading}</div>
      <div
        class="dossier-list"
        onMouseLeave={() => props.onActivate({ title: '', meta: '', description: '' })}
      >
        <For each={props.entries}>
          {(entry, idx) => {
            const isOpen = () => openIndices().has(idx());
            const isActive = () => props.activeTitle === entry.title;
            const meta = () => splitMeta(entry.meta);

            return (
              <article
                class="dossier-item"
                classList={{ active: isActive(), open: isOpen() }}
                onMouseEnter={() => props.onActivate(entry)}
              >
                <button
                  type="button"
                  class="dossier-head"
                  aria-expanded={isOpen()}
                  onClick={() => toggleOpen(idx(), entry)}
                >
                  <h2>{entry.title}</h2>
                  <span class="dossier-meta-wrap">
                    <Show when={meta().lang || meta().rest}>
                      <span class="dossier-meta">
                        <Show when={meta().rest}>
                          <span>{meta().rest}</span>
                        </Show>
                        <Show when={meta().lang}>
                          {(code) => <LangIcon code={code()} />}
                        </Show>
                      </span>
                    </Show>
                    <span class="dossier-toggle" aria-hidden="true">
                      {isOpen() ? '−' : '+'}
                    </span>
                  </span>
                </button>

                <Show when={isOpen() && (entry.description || (entry.links && entry.links.length > 0))}>
                  <div class="dossier-body">
                    <Show when={entry.description}>
                      <p>{entry.description}</p>
                    </Show>
                    <Show when={entry.links && entry.links.length > 0}>
                      <div class="dossier-links">
                        <For each={entry.links}>
                          {(link) => (
                            <a href={link.url} target="_blank" rel="noopener">
                              {link.label}
                            </a>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                </Show>
              </article>
            );
          }}
        </For>
      </div>
      <Show when={safeMoreLink()}>
        {(link) => (
          <div class="dossier-footer">
            <a class="dossier-more-link" href={link().url} target="_blank" rel="noopener">
              {link().label}
            </a>
          </div>
        )}
      </Show>
    </section>
  );
}
