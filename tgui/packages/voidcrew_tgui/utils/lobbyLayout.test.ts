import { expect, test } from 'bun:test';
import {
  BEZEL,
  computeLayout,
  DISCORD_KEY_W,
  NARROW_ROWS,
  START_KEY_W,
} from '../interfaces/LobbyTerminal/layout';
import { wrap } from '../interfaces/LobbyTerminal/term';

test('the full administrator deck fits the reported tall viewport', () => {
  const extra = START_KEY_W + DISCORD_KEY_W;
  const layout = computeLayout(1717, 1330, 1, 0.6, extra);
  expect((BEZEL.minWidth + extra) * layout.s).toBeLessThanOrEqual(1717);
  expect(layout.s).toBe(2);
});

test('Windows pixel snapping cannot push the footer beyond the pane', () => {
  for (const width of [640, 768, 900, 1024, 1280, 1320, 1366, 1440, 1717, 1920]) {
    for (const dpr of [1, 1.25, 1.5, 1.75, 2]) {
      for (const extra of [0, START_KEY_W, DISCORD_KEY_W, START_KEY_W + DISCORD_KEY_W]) {
        const layout = computeLayout(width, 1330, dpr, 0.6, extra);
        expect((BEZEL.minWidth + extra) * layout.s).toBeLessThanOrEqual(width);
        expect(BEZEL.baseHeight * layout.s).toBeLessThanOrEqual(1330);
        expect(layout.s * dpr).toBeCloseTo(Math.round(layout.s * dpr), 8);
      }
    }
  }
});

test('the tray stays inside small panes even with both extra keys', () => {
  const extra = START_KEY_W + DISCORD_KEY_W;
  for (const width of [472, 480, 536]) {
    const layout = computeLayout(width, 360, 1, 0.75, extra);
    expect((BEZEL.minWidth + extra) * layout.s).toBeLessThanOrEqual(width);
  }
});

test('wide short panes retain enough rows for the editor', () => {
  for (const width of [1280, 1920, 2560]) {
    const layout = computeLayout(width, 480, 1, 0.75);
    expect(layout.rows).toBeGreaterThanOrEqual(NARROW_ROWS);
    expect(layout.fs).toBeGreaterThanOrEqual(11);
    expect(layout.oy).toBeGreaterThanOrEqual(0);
  }
});

test('compact character rows keep whole words and break long names at a hyphen', () => {
  expect(wrap('Марк Vega', 5)).toEqual(['Марк', 'Vega']);
  expect(wrap('Александра Новикова-Волкова', 14)).toEqual([
    'Александра',
    'Новикова-',
    'Волкова',
  ]);
  expect(wrap('Engineering', 6)).toEqual(['Engine', 'ering']);
});
