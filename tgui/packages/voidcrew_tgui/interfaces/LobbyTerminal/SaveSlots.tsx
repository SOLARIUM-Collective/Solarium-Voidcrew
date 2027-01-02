/**
 * SAVED SHIPS box on the shipyard home: one card per slot with the ship's floor plan,
 * name, class, what it carries and LOAD, a denial line, or UNDER WAY. Too narrow for three
 * cards, it becomes a one-line-per-slot list.
 */
import type { ReactNode } from 'react';
import { useBackend } from 'tgui/backend';

import { PlanPic } from './PlanPic';
import { Blocks, cut, Frame, Put, pad, RPut, wrap, wrapMax } from './term';
import type { LobbyData, SaveCard } from './types';
import { Key, thousands, type YardCtx } from './YardTab';

const MIN_CARD = 26;

type Props = {
  saves: (SaveCard | null)[];
  x: number;
  y: number;
  w: number;
  h: number;
  ctx: YardCtx;
};

/** LOAD, or CONFIRM after the first press when loading leaves a crew. */
function useLoad(ctx: YardCtx) {
  const { act } = useBackend<LobbyData>();
  return (sv: SaveCard) => {
    const key = `load${sv.slot}`;
    if (ctx.crewChange && ctx.view.confirm !== key) {
      ctx.set({ confirm: key });
      return;
    }
    ctx.set({ confirm: null });
    act('yard_load', { slot: sv.slot, leave_crew: ctx.crewChange ? 1 : 0 });
  };
}

export function SaveSlots(props: Props) {
  const { saves, x, y, w, h, ctx } = props;
  const gap = 2;
  const n = Math.max(1, saves.length);
  const cardW = Math.floor((w - 4 - gap * (n - 1)) / n);
  if (cardW < MIN_CARD || h < 14) {
    return <SaveList {...props} />;
  }
  return (
    <Frame x={x} y={y} w={w} h={h} title="СОХРАНЁННЫЕ КОРАБЛИ">
      {saves.map((sv, i) => (
        <Card
          key={i}
          sv={sv}
          n={sv?.slot || i + 1}
          x={x + 2 + i * (cardW + gap)}
          y={y + 1}
          w={cardW}
          h={h - 2}
          ctx={ctx}
        />
      ))}
    </Frame>
  );
}

function Card(props: {
  sv: SaveCard | null;
  n: number;
  x: number;
  y: number;
  w: number;
  h: number;
  ctx: YardCtx;
}) {
  const { sv, n, x, y, w, h, ctx } = props;
  const load = useLoad(ctx);
  const out: ReactNode[] = [];
  if (!sv) {
    return (
      <Frame x={x} y={y} w={w} h={h} title={`СЛОТ ${n}`} dim>
        <Put
          x={x + Math.floor((w - 5) / 2)}
          y={y + Math.floor(h / 2)}
          cls="faint"
        >
          ПУСТО
        </Put>
      </Frame>
    );
  }
  const ix = x + 2;
  const iw = w - 4;
  const denied = !!sv.denial;
  const fit = sv.fit || [];

  const lines: [string, number | null, string][] = fit.map((f) => [
    f[0],
    f[1],
    f[2] ?? 'red',
  ]);
  if (sv.lab) {
    lines.push(['Лабораторные машины', sv.lab, '']);
  }
  if (sv.cargo) {
    lines.push(['Грузовые машины', sv.cargo, 'amb']);
  }
  if (sv.research) {
    lines.push([`Исследования: ${sv.research} узлов`, null, '']);
  }
  if (sv.funds) {
    lines.push([`Хранит ${thousands(sv.funds)} кр.`, null, 'amb']);
  }

  const nameRows = Math.min(2, wrap(sv.name.toUpperCase(), iw).length);
  const hasStats = sv.mass !== undefined || sv.crew !== undefined;
  // Rows below the lines: the key, or a two-line denial, or LEAVES + the key.
  const foot = denied ? 2 : 1 + (ctx.crewChange ? 1 : 0);
  // The plan shrinks (to 3 rows) before the first few fit lines are cut.
  // Short cards drop the blank row under the stats.
  const statRows = hasStats ? (h < 15 ? 1 : 2) : 1;
  const fixed = 4 + nameRows + 1 + statRows + foot;
  const prH = sv.plan
    ? Math.max(2, Math.min(11, h - fixed - Math.min(4, lines.length)))
    : 0;
  if (sv.plan) {
    out.push(
      <PlanPic
        key="plan"
        x={ix}
        y={y + 1.5}
        w={iw}
        h={prH - 0.5}
        plan={sv.plan}
        faded={denied}
      />,
    );
  }
  let yy = y + 1 + prH + 1;
  const nameLines = wrap(sv.name.toUpperCase(), iw);
  const nm = nameLines.slice(0, 2);
  if (nameLines.length > 2) {
    nm[1] = `${pad(nm[1], iw - 1)}.`;
  }
  nm.forEach((l, i) => {
    out.push(
      <Put key={`n${i}`} x={ix} y={yy++} cls={denied ? 'dim' : ''}>
        {l}
      </Put>,
    );
  });
  out.push(
    <Put key="cls" x={ix} y={yy++} cls="dim">
      {pad(sv.class, iw)}
    </Put>,
  );
  if (hasStats) {
    const crewX =
      sv.mass === undefined ? ix : ix + iw - 7 - String(sv.crew ?? '').length;
    if (sv.mass !== undefined) {
      out.push(
        <Put key="ml" x={ix} y={yy} cls="dim">
          МАССА
        </Put>,
        <Put key="mv" x={ix + 6} y={yy} cls={denied ? 'dim' : ''}>
          {cut(`${thousands(sv.mass)} t`, sv.crew !== undefined ? crewX - ix - 7 : iw - 6)}
        </Put>,
      );
    }
    if (sv.crew !== undefined) {
      out.push(
        <Put key="cl" x={crewX} y={yy} cls="dim">
          ЭКИПАЖ
        </Put>,
        <Put key="cv" x={crewX + 7} y={yy} cls={denied ? 'dim' : ''}>
          {String(sv.crew)}
        </Put>,
      );
    }
    yy += statRows;
  } else {
    yy += 1;
  }

  const room = Math.max(0, y + h - 2 - foot - yy);
  const show =
    lines.length > room ? lines.slice(0, Math.max(0, room - 1)) : lines;
  show.forEach(([label, count, cls], i) => {
    out.push(
      <Blocks
        key={`b${i}`}
        x={ix}
        y={yy}
        n={1}
        cls={cls === 'red' ? 'rblk' : cls === 'amb' ? 'ablk' : 'dim'}
        frac={0.35}
      />,
      <Put key={`l${i}`} x={ix + 2} y={yy} cls={denied ? 'faint' : 'dim'}>
        {pad(label, count ? iw - 8 : iw - 2)}
      </Put>,
    );
    if (count) {
      out.push(
        <RPut key={`c${i}`} x={ix + iw} y={yy} cls={denied ? 'faint' : ''}>
          {cut(String(count), 5)}
        </RPut>,
      );
    }
    yy++;
  });
  if (room > 0 && show.length < lines.length) {
    out.push(
      <Put key="more" x={ix + 2} y={yy++} cls="faint">
        {`+${lines.length - show.length} ещё`}
      </Put>,
    );
  }

  const by = y + h - 2;
  if (sv.denial) {
    const denial = wrapMax(sv.denial, iw, 2);
    denial.forEach((l, i) => {
      out.push(
        <Put key={`d${i}`} x={ix} y={by - denial.length + 1 + i} cls="amb">
          {l}
        </Put>,
      );
    });
  } else if (sv.locked) {
    out.push(
      <Put key="uw" x={ix} y={by} cls="faint">
        В ПУТИ
      </Put>,
    );
  } else {
    const confirming = ctx.view.confirm === `load${sv.slot}`;
    if (ctx.crewChange && confirming) {
      out.push(
        <Put key="lv" x={ix} y={by - 1} cls="amb">
          {pad(`УХОДИТ ${ctx.crewChange.toUpperCase()}`, iw)}
        </Put>,
      );
    }
    out.push(
      <Key
        key="load"
        x={ix}
        y={by}
        label={confirming ? 'ПОДТВЕРДИТЬ' : 'ЗАГРУЗИТЬ'}
        cls="inv"
        disabled={!ctx.open}
        onClick={() => load(sv)}
      />,
    );
  }

  return (
    <Frame x={x} y={y} w={w} h={h} title={`СЛОТ ${n}`} dim>
      {out}
    </Frame>
  );
}

/** Narrow windows: one line per slot. */
function SaveList(props: Props) {
  const { saves, x, y, w, h, ctx } = props;
  const load = useLoad(ctx);
  const out: ReactNode[] = [];
  const leaving = ctx.crewChange && ctx.view.confirm?.startsWith('load');
  const room = h - 2 - (leaving ? 1 : 0);
  const spaced = room > saves.length * 3;
  const compact = room < saves.length * 2;
  let yy = y + (spaced ? 2 : 1);
  const keyW = '[ ПОДТВЕРДИТЬ ]'.length;
  saves.forEach((sv, i) => {
    if (yy > y + room) {
      return;
    }
    const n = sv?.slot || i + 1;
    out.push(
      <Put key={`s${i}`} x={x + 3} y={yy} cls="dim">
        {String(n)}
      </Put>,
    );
    if (!sv) {
      out.push(
        <Put key={`e${i}`} x={x + 6} y={yy} cls="faint">
          ПУСТО
        </Put>,
      );
      yy += spaced ? 2 : 1;
      return;
    }
    const nameW = Math.max(4, w - 6 - keyW - 4);
    out.push(
      <Put key={`n${i}`} x={x + 6} y={yy} cls={sv.denial ? 'dim' : ''} title={sv.class}>
        {pad(sv.name.toUpperCase(), nameW)}
      </Put>,
    );
    if (sv.denial) {
      out.push(
        <Put
          key={`d${i}`}
          x={compact ? x + w - keyW - 3 : x + 6}
          y={compact ? yy : yy + 1}
          cls="amb"
          title={sv.denial}
        >
          {pad(sv.denial, compact ? keyW : w - 9)}
        </Put>,
      );
    } else if (sv.locked) {
      out.push(
        <RPut key={`u${i}`} x={x + w - 3} y={yy} cls="faint">
          В ПУТИ
        </RPut>,
      );
    } else {
      const confirming = ctx.view.confirm === `load${sv.slot}`;
      if (!compact) {
        out.push(
          <Put key={`c${i}`} x={x + 6} y={yy + 1} cls="dim">
            {pad(sv.class, w - 9)}
          </Put>,
        );
      }
      out.push(
        <Key
          key={`k${i}`}
          x={x + w - 3}
          y={yy}
          right
          label={confirming ? 'ПОДТВЕРДИТЬ' : 'ЗАГРУЗИТЬ'}
          cls="inv"
          disabled={!ctx.open}
          onClick={() => load(sv)}
        />,
      );
    }
    yy += spaced ? 3 : compact ? 1 : 2;
  });
  if (leaving && ctx.crewChange) {
    out.push(
      <Put key="lv" x={x + 3} y={y + h - 2} cls="amb">
        {pad(`УХОДИТ ${ctx.crewChange.toUpperCase()}`, w - 6)}
      </Put>,
    );
  }
  return (
    <Frame x={x} y={y} w={w} h={h} title="СОХРАНЁННЫЕ КОРАБЛИ">
      {out}
    </Frame>
  );
}
