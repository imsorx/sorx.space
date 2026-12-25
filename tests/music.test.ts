import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_PREVIEW_SECONDS,
  TOTAL_PROGRESS_SEGMENTS,
  formatTime,
  getProgressSegments,
  getSeekTime,
  parseMusicTrack
} from '../src/lib/music';

describe('music constants', () => {
  test('exports expected defaults', () => {
    expect(DEFAULT_PREVIEW_SECONDS).toBe(30);
    expect(TOTAL_PROGRESS_SEGMENTS).toBe(24);
  });
});

describe('formatTime', () => {
  test('formats finite non-negative seconds as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(8.7)).toBe('0:08');
    expect(formatTime(30)).toBe('0:30');
    expect(formatTime(65)).toBe('1:05');
  });

  test('clamps negative, NaN, and infinite values to 0:00', () => {
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('getProgressSegments', () => {
  test('maps currentTime across totalSegments with clamping', () => {
    expect(getProgressSegments(0, 30, 24)).toBe(0);
    expect(getProgressSegments(15, 30, 24)).toBe(12);
    expect(getProgressSegments(30, 30, 24)).toBe(24);
    expect(getProgressSegments(40, 30, 24)).toBe(24);
  });

  test('returns 0 for invalid duration, currentTime, or segment count', () => {
    expect(getProgressSegments(10, 0, 24)).toBe(0);
    expect(getProgressSegments(10, -5, 24)).toBe(0);
    expect(getProgressSegments(10, Number.NaN, 24)).toBe(0);
    expect(getProgressSegments(Number.NaN, 30, 24)).toBe(0);
    expect(getProgressSegments(-2, 30, 24)).toBe(0);
    expect(getProgressSegments(15, 30, 0)).toBe(0);
  });
});

describe('getSeekTime', () => {
  test('computes seek timestamp for valid segment indices', () => {
    expect(getSeekTime(0, 24, 30)).toBe(0);
    expect(getSeekTime(12, 24, 30)).toBe(15);
    expect(getSeekTime(23, 24, 30)).toBeCloseTo((23 / 24) * 30, 6);
  });

  test('returns null for out-of-range segments or invalid duration', () => {
    expect(getSeekTime(-1, 24, 30)).toBeNull();
    expect(getSeekTime(24, 24, 30)).toBeNull();
    expect(getSeekTime(5, 0, 30)).toBeNull();
    expect(getSeekTime(5, 24, 0)).toBeNull();
    expect(getSeekTime(5, 24, Number.NaN)).toBeNull();
    expect(getSeekTime(5, 24, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('parseMusicTrack', () => {
  test('parses a complete valid track', () => {
    const raw = {
      title: 'Midnight City',
      artist: 'M83',
      album: "Hurry Up, We're Dreaming",
      artwork_url: 'https://is1-ssl.mzstatic.com/image/thumb/cover.jpg',
      preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a',
      spotify_url: 'https://open.spotify.com/track/123',
      itunes_track_id: 472909800,
      duration_seconds: 30
    };
    expect(parseMusicTrack(raw)).toEqual(raw);
  });

  test('normalizes empty or unsafe preview_url to empty string', () => {
    expect(
      parseMusicTrack({
        title: 'Midnight City',
        artist: 'M83',
        preview_url: ''
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: ''
    });

    expect(
      parseMusicTrack({
        title: 'Midnight City',
        artist: 'M83',
        preview_url: 'javascript:alert(1)'
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: ''
    });
  });

  test('omits unsafe optional URLs and invalid optional numeric fields', () => {
    expect(
      parseMusicTrack({
        title: '  Midnight City  ',
        artist: '  M83 ',
        album: '   ',
        artwork_url: 'data:text/html,boom',
        preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a',
        spotify_url: 'javascript:alert(1)',
        itunes_track_id: -1,
        duration_seconds: 0
      })
    ).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      preview_url: 'https://audio-ssl.itunes.apple.com/preview.m4a'
    });
  });

  test('returns null for non-objects or missing title/artist', () => {
    expect(parseMusicTrack(null)).toBeNull();
    expect(parseMusicTrack([])).toBeNull();
    expect(parseMusicTrack('oops')).toBeNull();
    expect(parseMusicTrack({ artist: 'M83', preview_url: '' })).toBeNull();
    expect(parseMusicTrack({ title: '  ', artist: 'M83', preview_url: '' })).toBeNull();
    expect(parseMusicTrack({ title: 'Midnight City', artist: '', preview_url: '' })).toBeNull();
  });
});
