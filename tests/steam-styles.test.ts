import { describe, expect, test } from 'bun:test';

const css = await Bun.file(new URL('../src/styles.css', import.meta.url)).text();

function extractBlock(source: string, marker: string): string {
  const start = source.indexOf(marker);
  if (start === -1) return '';
  const open = source.indexOf('{', start);
  if (open === -1) return '';
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  return '';
}

describe('SteamSection CSS safeguards', () => {
  test('.steam-profile-link wraps long unbroken display names', () => {
    const block = extractBlock(css, '.steam-profile-link {');
    expect(block).toContain('min-width: 0;');
    expect(block).toContain('overflow-wrap: anywhere;');
  });

  test('.steam-retry meets 44px minimum width on mobile viewports', () => {
    const media = extractBlock(css, '@media (max-width: 880px)');
    expect(media).toMatch(/\.steam-retry[\s\S]*min-width:\s*44px/);
  });
});
