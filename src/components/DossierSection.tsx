import { createSignal, For, Show } from 'solid-js';
import type { DossierEntry } from '../types';

interface DossierSectionProps {
  heading: string;
  entries: DossierEntry[];
  activeTitle: string;
  defaultOpenIndex?: number;
  onActivate: (entry: DossierEntry) => void;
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

  return (
    <>
      <div class="section-tag">{props.heading}</div>
      <div class="dossier-list">
        <For each={props.entries}>
          {(entry, idx) => {
            const isOpen = () => openIndices().has(idx());
            const isActive = () => props.activeTitle === entry.title;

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
                    <Show when={entry.meta}>
                      <span class="dossier-meta">{entry.meta}</span>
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
    </>
  );
}
