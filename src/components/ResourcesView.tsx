import { createMemo, createSignal, For, Show } from 'solid-js';
import type { BookmarkCategory } from '../types';

interface ResourcesViewProps {
  categories: BookmarkCategory[];
  onActivate: (title: string) => void;
}

export function ResourcesView(props: ResourcesViewProps) {
  const [query, setQuery] = createSignal('');
  const [activeTitle, setActiveTitle] = createSignal(props.categories[0]?.title ?? '');

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    if (!q) return props.categories;
    return props.categories
      .map((cat) => {
        const titleMatch = cat.title.toLowerCase().includes(q);
        const items = titleMatch
          ? cat.items
          : cat.items.filter((it) => it.label.toLowerCase().includes(q));
        return { ...cat, items };
      })
      .filter((cat) => cat.items.length > 0);
  });

  const activate = (cat: BookmarkCategory) => {
    setActiveTitle(cat.title);
    props.onActivate(cat.title);
  };

  return (
    <div>
      <div class="resources-header">
        <div class="section-tag" style={{ 'margin-bottom': 0 }}>
          01 / Bookmarks &amp; Web Resources
        </div>
        <input
          type="search"
          class="filter-input"
          aria-label="Filter resources"
          placeholder="Filter resources..."
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>

      <div class="dossier-list">
        <Show
          when={filtered().length > 0}
          fallback={
            <p class="resources-empty">No resources matching &ldquo;{query().trim()}&rdquo;.</p>
          }
        >
          <For each={filtered()}>
            {(cat) => (
              <article
                class="dossier-item open"
                classList={{ active: activeTitle() === cat.title }}
                onMouseEnter={() => activate(cat)}
                onClick={() => activate(cat)}
              >
                <div class="dossier-head">
                  <h2>{cat.title}</h2>
                  <span class="dossier-meta">{cat.items.length} LINKS</span>
                </div>

                <div class="dossier-body">
                  <Show when={cat.note}>
                    <p class="resource-note">{cat.note}</p>
                  </Show>
                  <div class="link-grid">
                    <For each={cat.items}>
                      {(item) => (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener"
                          class="link-row"
                        >
                          <span>{item.label}</span>
                          <span class="link-arrow">↗</span>
                        </a>
                      )}
                    </For>
                  </div>
                </div>
              </article>
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
