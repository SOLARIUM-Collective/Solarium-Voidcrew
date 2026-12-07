import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, expect, mock, test } from 'bun:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

if (typeof document === 'undefined') {
  GlobalRegistrator.register();
}
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let requests: unknown[] = [];
let selected = ['ordinary', 'shooter'];
let incompatible: string[] = [];
const entry = (name: string) => ({ name, display_name: name, description: name, icon: 'user', value: 0 });
const serverData = { astramilitarum_classes: { class_names: ['Shooter', 'Mechanic'], class_info: { shooter: entry('Shooter'), mechanic: entry('Mechanic') } } };
mock.module('tgui/backend', () => ({ useBackend: () => ({
  data: { selected_quirks: selected, species_disallowed_quirks: incompatible },
  act: (...args: unknown[]) => requests.push(args),
}) }));
mock.module('tgui/interfaces/PreferencesMenu/useServerPrefs', () => ({ useServerPrefs: () => serverData }));
const { ClassesPage } = await import('../components/ClassesPage');

async function renderPage() {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<ClassesPage />));
  return { container, root };
}

test('selecting a class sends a request without modifying server-owned quirks', async () => {
  selected = ['ordinary', 'shooter']; incompatible = []; requests = [];
  const original = [...selected];
  const { container, root } = await renderPage();
  const tile = [...container.querySelectorAll('.PreferencesMenu__Quirks__QuirkList__quirk')].find(node => node.textContent?.includes('Mechanic'))!;
  await act(async () => { tile.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(requests).toEqual([['set_astramilitarum_class', { quirk: 'Mechanic' }]]);
  expect(selected).toEqual(original);
  await act(async () => root.unmount()); container.remove();
});

test('clicking the current class requests its removal without dropping ordinary quirks locally', async () => {
  selected = ['ordinary', 'shooter']; incompatible = []; requests = [];
  const { container, root } = await renderPage();
  const tile = [...container.querySelectorAll('.PreferencesMenu__Quirks__QuirkList__quirk')].find(node => node.textContent?.includes('Shooter'))!;
  await act(async () => { tile.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(requests).toEqual([['set_astramilitarum_class', { quirk: 'Shooter' }]]);
  expect(selected).toEqual(['ordinary', 'shooter']);
  await act(async () => root.unmount()); container.remove();
});

test('a species-incompatible class cannot send a selection request', async () => {
  selected = ['ordinary', 'shooter']; incompatible = ['Mechanic']; requests = [];
  const { container, root } = await renderPage();
  const tile = [...container.querySelectorAll('.PreferencesMenu__Quirks__QuirkList__quirk')].find(node => node.textContent?.includes('Mechanic'))!;
  await act(async () => { tile.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(requests).toEqual([]);
  await act(async () => root.unmount()); container.remove();
});

afterAll(() => mock.restore());
