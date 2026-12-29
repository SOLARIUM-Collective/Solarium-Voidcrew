import { useEffect, useState } from 'react';
import { useBackend } from 'tgui/backend';

import { cut, Put, pad, Rule, useGrid } from './term';
import type { LobbyData, TabId } from './types';

export const TABS: [TabId, string][] = [
  ['crews', 'ЭКИПАЖИ'],
  ['shipyard', 'ВЕРФЬ'],
  ['housing', 'АВАНПОСТ'],
  ['character', 'ПЕРСОНАЖ'],
];

// Keep room for the back key when the editor shares the tab row.
const tabGap = (cols: number) => (cols < 58 ? 1 : 3);
export const tabsEnd = (cols: number) =>
  1 + TABS.reduce((width, [, label]) => width + label.length + 2, 0) +
  (TABS.length - 1) * tabGap(cols);

const two = (n: number) => String(Math.floor(n)).padStart(2, '0');

function hms(seconds: number) {
  const t = Math.max(0, Math.floor(seconds));
  return `${two(t / 3600)}:${two((t % 3600) / 60)}:${two(t % 60)}`;
}

function ms(seconds: number) {
  const t = Math.max(0, Math.floor(seconds));
  return `${two(t / 60)}:${two(t % 60)}`;
}

/** Seconds since the last server value arrived, ticking once a second. */
function useElapsed(stamp: number) {
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setSince(Date.now());
    setNow(Date.now());
  }, [stamp]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return Math.max(0, (now - since) / 1000);
}

function clockText(data: LobbyData, elapsed: number): string {
  const { phase, clock } = data;
  switch (phase) {
    case 'playing':
      return hms(clock / 10 + elapsed);
    case 'loading':
    case 'pregame':
      if (clock < 0) {
        return 'ОТПРАВЛЕНИЕ ЗАДЕРЖАНО';
      }
      return clock > 0 ? `ОТПРАВЛЕНИЕ ${ms(clock - elapsed)}` : 'СКОРО ОТПРАВЛЕНИЕ';
    case 'setup':
      return 'ОТПРАВЛЯЕМСЯ';
    default:
      return 'ПОРТ ЗАКРЫТ';
  }
}

/** Title bar (row 0), tab bar (row 2) and its rule (row 3). */
export function Header(props: { tab: TabId; setTab: (tab: TabId) => void }) {
  const { tab, setTab } = props;
  const { data } = useBackend<LobbyData>();
  const { cols, narrow } = useGrid();
  const elapsed = useElapsed(data.clock);

  const title = data.port
    ? ` ${data.port.toUpperCase()}  :  БЮРО ПРИЧАЛОВ`
    : ' БЮРО ПРИЧАЛОВ';
  let right = clockText(data, elapsed);
  if (data.phase !== 'playing' || !narrow) {
    right = `${data.online} В СЕТИ   ${right}`;
  }
  if (data.admin_ready) {
    const [ready, admins, adminTotal] = data.admin_ready;
    right = `${ready} ГОТОВЫ  ${admins}/${adminTotal} АДМ   ${right}`;
  }

  if (right.length > cols - 2) {
    right = right.slice(right.length - Math.max(0, cols - 2));
  }
  // The port name gives way to the clock: cut it, never run it under the right-hand text.
  const titleRoom = cols - right.length - 3;
  const titleText = data.port && title.length > titleRoom
    ? cut(` ${data.port.toUpperCase()}`, titleRoom)
    : cut(title, titleRoom);

  let x = 1;
  const tabs = TABS.map(([id, label]) => {
    const text = ` ${label} `;
    const at = x;
    x += text.length + tabGap(cols);
    return (
      <Put
        key={id}
        x={at}
        y={2}
        cls={id === tab ? 'inv' : 'dim'}
        hoverCls={id === tab ? 'inv' : ''}
        onClick={() => setTab(id)}
        tab
      >
        {text}
      </Put>
    );
  });

  return (
    <>
      <Put x={0} y={0} cls="inv">
        {`${pad(titleText, cols - 1 - right.length)}${right} `}
      </Put>
      {tabs}
      <Rule x={0} y={3} w={cols} />
    </>
  );
}
