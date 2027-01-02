import { expect, test } from 'bun:test';
import { lobbyPalette, lobbySchemes } from './lobbyPalette';

test('the original terminal is the default and fallback', () => {
  const green = lobbyPalette();
  expect(green['--lt-ph']).toBe('#7effbf');
  expect(green['--lt-bg']).toBe('#07130d');
  expect(lobbyPalette('green', '#ffaacc')).toEqual(green);
  expect(lobbyPalette('unknown')).toEqual(green);
  expect(lobbyPalette('custom', 'invalid')).toEqual(green);
});

test('each preset has a distinct tint and ignores the stored custom colour', () => {
  const schemes = Object.keys(lobbySchemes).filter((id) => id !== 'custom');
  const palettes = schemes.map((id) => lobbyPalette(id));
  expect(new Set(palettes.map((p) => p['--lt-rgb'])).size).toBe(7);
  for (const id of schemes) {
    expect(lobbyPalette(id, '#ff0000')).toEqual(lobbyPalette(id));
  }
});

test('custom colour accepts both hex formats and keeps dark text legible', () => {
  const lavender = lobbyPalette('custom', '#BB9AFF');
  expect(lavender).toEqual(lobbyPalette('custom', 'bb9aff'));
  expect(lavender['--lt-rgb']).toBe('187,154,255');
  for (const hex of ['#000000', '#000077', '#300502']) {
    const [r, g, b] = lobbyPalette('custom', hex)['--lt-rgb'].split(',').map(Number);
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeGreaterThan(140);
  }
});
