import type { Hull, ShipSubfaction } from './types';

/** A house style is granted for this launch; it does not unlock other finishes. */
export function affiliationCatalog(hulls: Hull[], subfaction: ShipSubfaction): Hull[] {
  return hulls
    .filter((hull) => Object.hasOwn(subfaction.hulls, hull.id))
    .map((hull) => ({
      ...hull,
      finishes: hull.finishes
        .filter((finish) => finish.id === subfaction.hulls[hull.id])
        .map((finish) => ({ ...finish, def: 1 as const, cost: {} })),
    }));
}
