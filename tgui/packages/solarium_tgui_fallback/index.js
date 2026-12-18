// SOLARIUM EDIT: render the empty anatomy panels without the private package.
import { createElement } from 'react';

/**
 * Fallback for the private Horusheresy TGUI package.
 *
 * Used when the Horusheresy submodule is not checked out. rspack swaps the
 * `solarium_tgui` alias to this package, and every lookup simply falls through
 * to the public voidcrew/core interface loaders in tgui/packages/tgui/routes.tsx.
 */
export const loadInterface = (_interfacePath) => null;

// SOLARIUM EDIT START: fallbacks for the private lobby and MOD panels.
export const AugmentsEditor = () => createElement('p', null, 'Нет доступных аугментаций');
export const HardlightControl = () => null;
export const MarkingsEditor = () => createElement('p', null, 'Нет доступных рисунков');
// SOLARIUM EDIT END
