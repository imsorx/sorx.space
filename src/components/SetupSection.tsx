import { For, Show } from 'solid-js';
import type { ResourceCategory } from '../types';

interface SetupSectionProps {
  categories: ResourceCategory[];
  startIndex: number;
  activeTitle: string;
  onActivate: (state: number, hud: string, title: string) => void;
}

export function SetupSection(props: SetupSectionProps) {
  return (
    <For each={props.categories}>
      {(cat, idx) => {
        const num = () => String(props.startIndex + idx()).padStart(2, '0');
        return (
          <section
            class="setup-section"
            classList={{ active: props.activeTitle === cat.title }}
            onMouseEnter={() => props.onActivate(cat.state, cat.hud, cat.title)}
          >
            <div class="section-tag">
              {num()} / {cat.title}
            </div>
            <Show when={cat.note}>
              <p class="setup-note">{cat.note}</p>
            </Show>
            <div class="spec-grid">
              <For each={cat.items}>
                {(item) => <div class="spec-item">{item.label}</div>}
              </For>
            </div>
          </section>
        );
      }}
    </For>
  );
}
