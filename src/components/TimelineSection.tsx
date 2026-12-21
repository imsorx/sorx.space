import { createMemo, createSignal, For, Show } from 'solid-js';
import type { RawTimelineEntry } from '../types';

interface TimelineSectionProps {
  entries: RawTimelineEntry[];
}

export function TimelineSection(props: TimelineSectionProps) {
  const [hoveredIdx, setHoveredIdx] = createSignal<number | null>(null);
  const [originHovered, setOriginHovered] = createSignal(false);
  const [openIndices, setOpenIndices] = createSignal<Set<number>>(new Set());

  const newestFirst = createMemo(() => [...props.entries].reverse());

  const formatPlace = (entry: RawTimelineEntry) =>
    [entry.venue, entry.location].filter(Boolean).join(' · ');

  const toggleOpen = (idx: number) => {
    setOpenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  return (
    <section class="timeline-section">
      <div class="section-tag">02 / Timeline</div>

      <div class="tl-git">
        <For each={newestFirst()}>
          {(entry, idx) => {
            const place = () => formatPlace(entry);
            const hasHighlights = () => Boolean(entry.highlights && entry.highlights.length > 0);
            const isOpen = () => openIndices().has(idx());

            return (
              <div
                class="tl-git-item"
                classList={{
                  active: hoveredIdx() === idx(),
                  expandable: hasHighlights(),
                  open: isOpen()
                }}
                onMouseEnter={() => setHoveredIdx(idx())}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <Show
                  when={hasHighlights()}
                  fallback={
                    <div class="tl-git-row">
                      <span class="tl-git-node" aria-hidden="true">
                        *
                      </span>
                      <span class="tl-git-year">{entry.range ?? entry.year}</span>
                      <span class="tl-git-branch" aria-hidden="true">
                        ──
                      </span>
                      <span class="tl-git-title-wrap">
                        <span class="tl-git-title">{entry.activity}</span>
                      </span>
                    </div>
                  }
                >
                  <button
                    type="button"
                    class="tl-git-row tl-git-btn"
                    aria-expanded={isOpen()}
                    onClick={() => toggleOpen(idx())}
                  >
                    <span class="tl-git-node" aria-hidden="true">
                      *
                    </span>
                    <span class="tl-git-year">{entry.range ?? entry.year}</span>
                    <span class="tl-git-branch" aria-hidden="true">
                      ──
                    </span>
                    <span class="tl-git-title-wrap">
                      <span class="tl-git-title">{entry.activity}</span>
                      <span class="tl-git-toggle" aria-hidden="true">
                        {isOpen() ? '−' : '+'}
                      </span>
                    </span>
                  </button>
                </Show>

                <div class="tl-git-sub">
                  <span class="tl-git-pipe" aria-hidden="true">
                    │
                  </span>
                  <div class="tl-git-detail">
                    <Show when={place()}>
                      <span class="tl-git-place">{place()}</span>
                    </Show>
                    <Show when={isOpen() && hasHighlights()}>
                      <ul class="tl-git-highlights">
                        <For each={entry.highlights}>
                          {(item) => <li>{item}</li>}
                        </For>
                      </ul>
                    </Show>
                  </div>
                </div>
              </div>
            );
          }}
        </For>

        <div
          class="tl-git-item tl-git-item-origin"
          classList={{ active: originHovered() }}
          onMouseEnter={() => setOriginHovered(true)}
          onMouseLeave={() => setOriginHovered(false)}
        >
          <div class="tl-git-row tl-git-row-origin">
            <span class="tl-git-node" aria-hidden="true">
              ○
            </span>
            <span class="tl-git-branch" aria-hidden="true">
              ──
            </span>
            <span class="tl-git-origin">origin</span>
          </div>
        </div>
      </div>
    </section>
  );
}
