import { afterAll, expect, mock, test } from 'bun:test';

const Lobby = () => <div>lobby</div>;
const Popup = () => <div>popup</div>;
let state: any = {};
const testGlobals = globalThis as typeof globalThis & { Byond: typeof Byond };
const previousByond = testGlobals.Byond;
testGlobals.Byond = { windowId: 'lobby_browser' } as typeof Byond;

mock.module('solarium_tgui', () => ({ loadInterface: () => undefined }));
mock.module('solarium_erp', () => ({ loadInterface: () => undefined }));
mock.module('../index', () => ({ loadInterface: () => ({ LobbyTerminal: Lobby }) }));
mock.module('../../tgui/backend', () => ({ useBackend: () => state }));
mock.module('../../tgui/debug', () => ({ useDebug: () => ({}) }));
mock.module('../../tgui/layouts', () => ({ Window: Object.assign(Popup, { Content: Popup }) }));
mock.module('../../tgui/interfaces/common/LoadingScreen', () => ({ LoadingScreen: () => null }));

const { getRoutedComponent } = await import('../../tgui/routes');

afterAll(() => {
  testGlobals.Byond = previousByond;
  mock.restore();
});

test('lobby refresh and suspend never mount popup geometry', () => {
  for (const suspended of [false, true]) {
    state = { suspended, config: { interface: { name: 'LobbyTerminal' }, refreshing: true } };
    const Component = getRoutedComponent();
    expect((Component as any)().type).toBe('div');
  }
});

test('early loading without interface config still recognizes the embedded browser', () => {
  state = { config: { refreshing: true } };
  const Component = getRoutedComponent();
  expect((Component as any)().type).toBe('div');
});

test('lobby returns after repeated refreshes without mounting Window', () => {
  for (let i = 0; i < 3; i++) {
    state = { config: { interface: { name: 'LobbyTerminal' }, refreshing: true } };
    expect((getRoutedComponent() as any)().type).toBe('div');
    state.config.refreshing = false;
    expect(getRoutedComponent()).toBe(Lobby);
  }
});

test('ordinary popup windows retain their loading layout', () => {
  Byond.windowId = 'tgui-window-1';
  state = { config: { interface: { name: 'PreferencesMenu' }, refreshing: true } };
  expect((getRoutedComponent() as any)().type).toBe(Popup);
  Byond.windowId = 'lobby_browser';
});
