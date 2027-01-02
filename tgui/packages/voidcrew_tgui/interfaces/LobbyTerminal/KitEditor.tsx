// SOLARIUM EDIT: keep the loadout grid open while editing the selected item.
import { DmIcon } from 'tgui-core/components';
import './appearance.scss';
import { useEffect, useRef, useState } from 'react';
import { useBackend } from 'tgui/backend';
import type {
  LoadoutCategory,
  LoadoutItem,
} from 'tgui/interfaces/PreferencesMenu/CharacterPreferences/loadout/base';

import { ColorEntry } from './ColorEntry';
import { fileColors } from './TraitsEditor';
import {
  Btn,
  Cycler,
  Field,
  Frame,
  Hit,
  Put,
  pad,
  useGrid,
} from './term';
import {
  type CellBox,
  type CharKitItem,
  KIT_NAME_MAX,
  type LobbyData,
} from './types';
import { usePrefsCatalog } from './usePrefsCatalog';

type Kit = Record<string, CharKitItem>;

/** Category column width. */
const CAT_W = 13;
/** Reserve two thumbnail/remove pairs even at small terminal font sizes. */
const PACK_W = 18;
/** Label column of the option rows under a packed item. */
const OPT_W = 9;
/** Names the server takes for a kit item (empty clears). */
const NAME_OK = /^[\x20-\x7e]*$/;
const NAME_BAD = /[<>/\\]/;
/** The category whose items stay at two (tg: /datum/loadout_category/pocket). */
const TWO_ALLOWED = 'Other';

/** The colours of a packed item, one per slot, "#rrggbb". */
function slotColors(item: CharKitItem | undefined, slots: number): string[] {
  const found = (item?.greyscale || '').match(/#[0-9a-f]{6}/gi) || [];
  const out: string[] = [];
  for (let i = 0; i < slots; i++) {
    out.push((found[i] || '#ffffff').toLowerCase());
  }
  return out;
}

/** The server stores names html-escaped; show them as typed. */
function unescapeName(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCharCode(parseInt(n, 16)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

type Line =
  | { kind: 'color'; slot: number; slots: number }
  | { kind: 'skin' }
  | { kind: 'name' };

export function KitEditor(props: CellBox) {
  const { x, y, w, h } = props;
  const { act, data } = useBackend<LobbyData>();
  const { narrow, cw, ch } = useGrid();
  const catalog = usePrefsCatalog();
  const char = data.char;
  const kitColors = data.char_static?.kit_colors || {};
  const [cat, setCat] = useState(0);
  const [search, setSearch] = useState('');
  const [focus, setFocus] = useState('');
  const activeTile = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeTile.current?.scrollIntoView({ block: 'nearest' });
  }, [focus, cat, search]);
  // Local copy after a click, dropped on the next push (a refused edit pushes too).
  const [local, setLocal] = useState<Kit | null>(null);
  useEffect(() => setLocal(null), [char]);

  if (!char || !catalog) {
    return null;
  }
  const tabs: LoadoutCategory[] = catalog.loadout?.loadout_tabs || [];
  if (!tabs.length) {
    return null;
  }
  const kit: Kit = local || char.kit || {};
  const ci = Math.min(cat, tabs.length - 1);
  const tab = tabs[ci];
  const tabOf = (path: string) =>
    tabs.findIndex((t) => t.contents.some((it) => it.path === path));

  const toggle = (item: LoadoutItem) => {
    const on = !(item.path in kit);
    const next: Kit = { ...kit };
    if (on) {
      // Show tg's duplicate rule at once: one per category, two in Other (oldest goes).
      const same = Object.keys(next).filter(
        (p) => tab.contents.some((it) => it.path === p) && p !== item.path,
      );
      const limit = tab.name === TWO_ALLOWED ? 2 : 1;
      while (same.length >= limit) {
        delete next[same.shift() as string];
      }
      next[item.path] = {};
    } else {
      delete next[item.path];
    }
    setLocal(next);
    act('char_kit', { path: item.path, on: on ? 1 : 0 });
  };

  const wide = !narrow && w >= 70;
  const packW = wide ? Math.max(PACK_W, Math.ceil(168 / cw) + 2) : 0;
  const ix = x + CAT_W + 3;
  const iw = w - CAT_W - 5 - packW;
  const top = y + 1;
  const bottom = y + h - 3;
  const catStep = h - 2 >= tabs.length * 2 ? 2 : 1;

  const query = search.trim().toLocaleLowerCase();
  const visible = tab.contents.filter((it) =>
    [it.name, it.group].some((text) => text?.toLocaleLowerCase().includes(query)),
  );
  const selected = tab.contents.filter((it) => it.path in kit);
  const item = selected.find((it) => it.path === focus) || selected[0];
  const lines: Line[] = [];
  if (item) {
    const slots = kitColors[item.path] || 0;
    for (let slot = 0; slot < slots; slot++) {
      lines.push({ kind: 'color', slot, slots });
    }
    if (item.reskins?.length) lines.push({ kind: 'skin' });
    if (item.buttons?.some((b) => b.act_key === 'set_name')) {
      lines.push({ kind: 'name' });
    }
  }
  const choose = (it: LoadoutItem) => {
    setFocus(it.path);
    toggle(it);
  };
  const step = (direction: number) => {
    const index = visible.indexOf(item);
    const next = index < 0
      ? (direction > 0 ? 0 : visible.length - 1)
      : (index + direction + visible.length) % visible.length;
    const target = visible[next];
    if (target.path in kit) setFocus(target.path);
    else choose(target);
  };
  const recent = fileColors(
    char.prefs,
    Object.keys(kit).flatMap((p) => slotColors(kit[p], kitColors[p] || 0)),
  );

  return (
    <>
      {tabs.map((t, i) => {
        const n = Object.keys(kit).filter((p) =>
          t.contents.some((it) => it.path === p),
        ).length;
        return (
          <CatRow
            key={t.name}
            x={x}
            y={top + i * catStep}
            name={t.name}
            count={n}
            cur={i === ci}
            onClick={() => {
              setCat(i);
              setSearch('');
              setFocus('');
            }}
          />
        );
      })}
      <section
        className="lt-appearance lt-hair-picker lt-kit-picker"
        data-appearance-controls=""
        aria-label="Снаряжение"
        style={{
          left: ix * cw,
          top: top * ch,
          width: iw * cw,
          height: (bottom - top + 1 - lines.length) * ch,
        }}
      >
        <div className="lt-hair-toolbar">
          <input
            type="search"
            aria-label="Поиск снаряжения"
            placeholder="Поиск по названию"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <button type="button" aria-label="Предыдущий предмет" disabled={!visible.length} onClick={() => step(-1)}>‹</button>
          <button type="button" aria-label="Следующий предмет" disabled={!visible.length} onClick={() => step(1)}>›</button>
        </div>
        <div className="lt-hair-grid" key={tab.name + query}>
          {visible.map((it) => {
            return (
              <button
                key={it.path}
                ref={it.path === focus ? activeTile : undefined}
                type="button"
                title={[it.group, it.name, ...(it.information || []).map((info) => info.tooltip)].filter(Boolean).join(' · ')}
                aria-label={it.name}
                aria-pressed={it.path in kit}
                onClick={() => choose(it)}
              >
                <KitIcon item={it} skin={kit[it.path]?.reskin} />
              </button>
            );
          })}
          {!visible.length && <div role="status">Предметы не найдены</div>}
        </div>
        {selected.length > 0 && (
          <div className="lt-kit-selected">
            {selected.map((it) => (
              <button key={it.path} type="button" aria-pressed={item === it}
                onClick={() => setFocus(it.path)} title={it.name}>
                {it.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {lines.map((line, i) => {
        const ly = bottom - lines.length + 1 + i;
        if (line.kind === 'color') {
          const cols = slotColors(kit[item.path], line.slots);
          return (
            <ColorEntry
              key={`${item.path}c${line.slot}`}
              x={ix}
              y={ly}
              w={iw}
              label={pad(
                line.slots > 1 ? `COLOUR ${line.slot + 1}` : 'COLOUR',
                OPT_W,
              )}
              value={cols[line.slot]}
              recent={recent}
              onSet={(color) =>
                act('char_kit_color', {
                  path: item.path,
                  slot: line.slot,
                  color,
                })
              }
            />
          );
        }
        if (line.kind === 'skin') {
          return (
            <SkinRow
              key={`${item.path}s`}
              x={ix}
              y={ly}
              w={iw}
              item={item}
              current={kit[item.path]?.reskin}
              onSkin={(skin) => act('char_kit_skin', { path: item.path, skin })}
            />
          );
        }
        return (
          <NameRow
            key={`${item.path}n`}
            x={ix}
            y={ly}
            w={iw}
            current={unescapeName(kit[item.path]?.name || '')}
            onName={(name) => act('char_kit_name', { path: item.path, name })}
          />
        );
      })}
      {!!wide && (
        <Packed
          x={x + w - packW - 2}
          y={y}
          w={packW}
          h={h - 2}
          tabs={tabs}
          kit={kit}
          kitColors={kitColors}
          onRemove={toggle}
          onJump={(path) => {
            const t = tabOf(path);
            if (t >= 0) {
              setCat(t);
              setSearch('');
              setFocus(path);
            }
          }}
        />
      )}
    </>
  );
}

function CatRow(props: {
  x: number;
  y: number;
  name: string;
  count: number;
  cur: boolean;
  onClick: () => void;
}) {
  const { x, y, name, count, cur, onClick } = props;
  return (
    <>
      {!!cur && (
        <Put x={x + 1} y={y} cls="inv">
          {' '.repeat(CAT_W)}
        </Put>
      )}
      <Put x={x + 2} y={y} cls={cur ? 'inv' : 'dim'}>
        {pad(name.toUpperCase(), CAT_W - 3)}
      </Put>
      {count > 0 && (
        <Put x={x + CAT_W - 1} y={y} cls={cur ? 'inv' : 'amb'}>
          {String(count)}
        </Put>
      )}
      <Hit x={x + 1} y={y} w={CAT_W} h={1} onClick={onClick} />
    </>
  );
}

function SkinRow(props: {
  x: number;
  y: number;
  w: number;
  item: LoadoutItem;
  current?: string;
  onSkin: (skin: string) => void;
}) {
  const { x, y, w, item, current, onSkin } = props;
  const skins = item.reskins || [];
  let i = skins.findIndex((s) => s.name === current);
  if (i < 0) {
    i = Math.max(
      0,
      skins.findIndex((s) => s.skin_icon_state === item.icon_state),
    );
  }
  const step = (d: number) =>
    onSkin(skins[(i + d + skins.length) % skins.length].name);
  return (
    <>
      <Put x={x} y={y} cls="dim">
        {'STYLE'}
      </Put>
      <Cycler
        x={x + OPT_W + 1}
        y={y}
        w={Math.max(6, Math.min(22, w - OPT_W - 5))}
        value={skins[i]?.name || ''}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
      />
    </>
  );
}

function NameRow(props: {
  x: number;
  y: number;
  w: number;
  current: string;
  onName: (name: string) => void;
}) {
  const { x, y, w, current, onName } = props;
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const dirty = text.trim() !== current;
  // The field takes the row; SET (9 cells) takes its end while there is an edit.
  const fw = Math.max(8, Math.min(KIT_NAME_MAX, w - 7 - (dirty ? 9 : 0)));
  // The server refuses markup characters, slashes and anything outside printable ASCII.
  const ok =
    text.trim().length <= KIT_NAME_MAX &&
    NAME_OK.test(text) &&
    !NAME_BAD.test(text);
  const send = () => {
    if (ok) {
      onName(text.trim());
    }
  };
  return (
    <>
      <Put x={x} y={y} cls="dim">
        {'NAME'}
      </Put>
      <Field
        x={x + 5}
        y={y}
        w={fw}
        value={text}
        max={KIT_NAME_MAX}
        onChange={setText}
        onEnter={send}
      />
      {!!dirty && (
        <Btn x={x + fw + 8} y={y} label="ОК" disabled={!ok} onClick={send} />
      )}
    </>
  );
}

// SOLARIUM EDIT: use the same reskin in both grids.
function KitIcon({ item, skin }: { item: LoadoutItem; skin?: string }) {
  const state = item.reskins?.find((s) => s.name === skin)?.skin_icon_state || item.icon_state;
  return item.icon && state ? (
    <DmIcon icon={item.icon} icon_state={state} fallback="?" />
  ) : <>?</>;
}

function Packed(props: {
  x: number;
  y: number;
  w: number;
  h: number;
  tabs: LoadoutCategory[];
  kit: Kit;
  kitColors: Record<string, number>;
  onJump: (path: string) => void;
  onRemove: (item: LoadoutItem) => void;
}) {
  const { x, y, w, h, tabs, kit, kitColors, onJump, onRemove } = props;
  const { cw, ch } = useGrid();
  const items = new Map<string, LoadoutItem>();
  for (const tab of tabs) {
    for (const it of tab.contents) items.set(it.path, it);
  }
  return (
    <>
      <Frame x={x} y={y} w={w} h={h} title="УПАКОВАНО" dim />
      <section
        className="lt-appearance lt-kit-packed"
        data-appearance-controls=""
        aria-label="Упаковано"
        style={{
          left: (x + 1) * cw,
          top: (y + 1) * ch,
          width: (w - 2) * cw,
          height: (h - 2) * ch,
        }}
      >
        {Object.keys(kit).map((path) => {
          const it = items.get(path);
          if (!it) return null;
          const own = kit[path].name;
          const name = own ? unescapeName(own) : it.name;
          return (
            <div key={path}>
              <button type="button" title={name} aria-label={name} onClick={() => onJump(path)}>
                <KitIcon item={it} skin={kit[path].reskin} />
                {!!kitColors[path] && (
                  <i style={{ backgroundColor: slotColors(kit[path], 1)[0] }} />
                )}
              </button>
              <button
                type="button"
                className="lt-kit-remove"
                title={`Убрать ${name}`}
                aria-label={`Убрать ${name}`}
                onClick={() => onRemove(it)}
              >×</button>
            </div>
          );
        })}
      </section>
    </>
  );
}
