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

describe('MusicSection CSS safeguards', () => {
  test('.music-track-info sets min-width: 0 and title/artist guard overflow', () => {
    const info = extractBlock(css, '.music-track-info {');
    const title = extractBlock(css, '.music-title {');
    const artist = extractBlock(css, '.music-artist {');
    expect(info).toContain('min-width: 0;');
    expect(title).toMatch(/overflow:\s*hidden|overflow-wrap:\s*anywhere/);
    expect(artist).toMatch(/overflow:\s*hidden|overflow-wrap:\s*anywhere/);
  });

  test(':focus-visible includes .music-play-btn, .music-seg-bar, .music-track-btn, and .music-spotify-link', () => {
    expect(css).toContain('.music-play-btn:focus-visible');
    expect(css).toContain('.music-seg-bar:focus-visible');
    expect(css).toContain('.music-track-btn:focus-visible');
    expect(css).toContain('.music-spotify-link:focus-visible');
  });

  test('.music-play-btn, .music-spotify-link, .music-seg-bar, and .music-track-btn meet 44px minimum height on mobile', () => {
    const media = extractBlock(css, '@media (max-width: 880px)');
    expect(media).toMatch(/\.music-play-btn[\s\S]*min-height:\s*44px/);
    expect(media).toMatch(/\.music-spotify-link[\s\S]*min-height:\s*44px/);
    expect(media).toMatch(/\.music-seg-bar[\s\S]*min-height:\s*44px/);
    expect(media).toMatch(/\.music-track-btn[\s\S]*min-height:\s*44px/);
  });
});
