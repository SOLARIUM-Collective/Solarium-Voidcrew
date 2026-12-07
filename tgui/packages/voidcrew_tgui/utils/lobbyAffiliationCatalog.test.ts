import { describe, expect, test } from 'bun:test';
import { affiliationCatalog } from '../interfaces/LobbyTerminal/affiliationCatalog';
import type { Hull, ShipSubfaction } from '../interfaces/LobbyTerminal/types';

const hull = (id: string): Hull => ({
  id, name: id, short: id, desc: '', cost: { misc: 4 }, free: 0,
  slots: [], modules: [], preview: null,
  finishes: ['standard', 'syndicate'].map((id) => ({
    id, name: id, desc: '', cost: { combat: 8 }, def: 0, slots: [], jobs: [],
  })),
});
const affiliation: ShipSubfaction = {
  id: 'gorlex', name: 'Gorlex', desc: '', prefix: 'SVG',
  hulls: { delta: 'syndicate', pill: null },
};

describe('lobby affiliation catalog', () => {
  test('excludes a hull unavailable to this faction', () => {
    expect(affiliationCatalog([hull('delta'), hull('squab')], affiliation).map((h) => h.id)).toEqual(['delta']);
  });
  test('grants only the assigned house style without charging for its unlock', () => {
    const [selected] = affiliationCatalog([hull('delta')], affiliation);
    expect(selected.finishes.map((f) => f.id)).toEqual(['syndicate']);
    expect(selected.finishes[0].cost).toEqual({});
    expect(selected.finishes[0].def).toBe(1);
    expect(selected.cost).toEqual({ misc: 4 });
  });
  test('does not change the global catalog or another affiliation', () => {
    const original = [hull('delta')];
    affiliationCatalog(original, affiliation);
    expect(original[0].finishes).toHaveLength(2);
    expect(original[0].finishes[1].cost).toEqual({ combat: 8 });
  });
  test('a hull with no assigned finish does not offer an unrelated style', () => {
    expect(affiliationCatalog([hull('pill')], affiliation)[0].finishes).toEqual([]);
  });
});
