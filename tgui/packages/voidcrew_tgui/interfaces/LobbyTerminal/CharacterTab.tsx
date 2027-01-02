/**
 * CHARACTER tab, layout A "personnel file" (CHARACTER-PLAN 2.2): FILES, the preview, the
 * PERSONNEL FILE cells and the crumbs; one editor sub-screen at a time.
 * Owner: C3.
 *
 * Editors get the inside of the frame CharacterTab draws for them: CellBox (x, y = frame top
 * + 1, w = frame width, h = frame height - 1), as the mockup's editors do. BODY, ROLES and KIT
 * keep the preview on the left; TRAITS and every narrow screen use the full width.
 */
import { type ReactNode, useEffect, useState } from 'react';
import { useBackend } from 'tgui/backend';

import { AppearanceEditor, type AppearanceGroup } from './AppearanceEditor';
import { BodyEditor } from './BodyEditor';
import { CharPreview } from './CharPreview';
import { parseHex } from './ColorEntry';
import { tabsEnd } from './Header';
import { KitEditor } from './KitEditor';
import { useBack } from './nav';
import { LEVELS, LEVEL_WIDTH, RolesEditor } from './RolesEditor';
import { TraitsEditor } from './TraitsEditor';
import {
  Frame,
  Put,
  pad,
  RPut,
  Rule,
  Swatch,
  TOP,
  useGrid,
  wrap,
  wrapMax,
} from './term';
import type {
  CellBox,
  CharData,
  CharDir,
  CharSection,
  CharStatic,
  LobbyData,
} from './types';
import {
  kitName,
  namedHex,
  nameOf,
  quirkOf,
  usePrefsCatalog,
} from './usePrefsCatalog';

const SECTIONS: [CharSection, string][] = [
  ['body', 'ТЕЛО'],
  ['roles', 'РОЛИ'],
  ['traits', 'ЧЕРТЫ'],
  ['kit', 'СНАРЯЖЕНИЕ'],
];
const EDIT = '[ ИЗМЕНИТЬ ]';
/** Facings in clockwise order: S, W, N, E. */
const TURN: CharDir[] = [2, 8, 1, 4];

/** A `[ LABEL ]` key, dim at rest, lit on hover (the mockup's key()). */
function Key(props: {
  x: number;
  y: number;
  label: string;
  cls?: string;
  bg?: boolean;
  onClick: () => void;
}) {
  const { x, y, label, cls = 'dim', bg, onClick } = props;
  return (
    <Put x={x} y={y} cls={cls} hoverCls="inv" bg={bg} onClick={onClick}>
      {label}
    </Put>
  );
}

/** The category with the highest level (first in role order on a tie), or null. */
function topRole(char: CharData, stat?: CharStatic) {
  let best: string | null = null;
  let lvl = 0;
  const order = stat?.roles.map((r) => r[0]) || Object.keys(char.roles);
  for (const cat of order) {
    const v = char.roles[cat] || 0;
    if (v > lvl) {
      lvl = v;
      best = cat;
    }
  }
  return best;
}

export function CharacterTab(props: { home: number }) {
  const { home } = props;
  const { act, data } = useBackend<LobbyData>();
  const { cols, rows, narrow, cw, ch } = useGrid();
  const cat = usePrefsCatalog();
  const [section, setSection] = useState<CharSection | null>(null);
  const [group, setGroup] = useState<AppearanceGroup>('Основное');
  const openAppearance = (next: AppearanceGroup) => {
    setGroup(next);
    setSection('body');
  };
  useBack(section ? () => setSection(null) : null);
  const [dir, setDir] = useState<CharDir>(2);

  useEffect(() => {
    act('char_open');
  }, []);
  useEffect(() => {
    setSection(null);
  }, [home]);

  const char = data.char;
  const stat = data.char_static;
  const showParts = section === 'body' && !!stat?.categories &&
    (group === 'Голова' || group === 'Тело' || group === 'Анатомия');
  useEffect(() => {
    if (!showParts) return;
    act('char_preview_parts', { enabled: true });
    return () => { act('char_preview_parts', { enabled: false }); };
  }, [showParts]);
  const h = rows - 1 - TOP;
  const name = String(char?.prefs.real_name ?? '');
  const NAME = name.toUpperCase();

  // ---- the preview with its turn keys and dress label
  const preview = (x: number, y: number, w: number, ph: number) => {
    const stackDress = !!char?.dress && w < 30;
    const previewH = ph - Number(stackDress);
    const ky = Math.min(
      Math.ceil(y + previewH) + 1,
      TOP + h - 2 - Number(stackDress),
    );
    const turn = (by: number) => {
      const i = TURN.indexOf(dir);
      setDir(TURN[(i + by + TURN.length) % TURN.length]);
    };
    const out: ReactNode[] = [
      <CharPreview key="pv" x={x} y={y} w={w} h={previewH} dir={dir} />,
      <Key key="tl" x={x} y={ky} label="[ < ]" onClick={() => turn(-1)} />,
      <Key
        key="tr"
        x={x + w - 5}
        y={ky}
        label="[ > ]"
        onClick={() => turn(1)}
      />,
    ];
    if (char?.dress && w > 10) {
      const role = topRole(char, stat);
      const automatic = showParts ? 'Голый: нижнее бельё' : role && role !== 'Silicon' ? role : 'Assistant';
      const dressWidth = stackDress ? w : w - 10;
      const autoLabel = `Авто · ${automatic}`;
      out.push(
        <select key="dress" aria-label="Одежда куклы" data-appearance-controls=""
          className="lt-preview-select"
          style={{
            left: (stackDress ? x : x + 5) * cw,
            top: (stackDress ? ky + 1 : ky) * ch,
            width: dressWidth * cw,
            height: ch,
          }}
          title={char.dress_override ? undefined : autoLabel}
          value={char.dress_override || ''}
          onChange={e => act('char_dress', { category: e.target.value })}>
          <option value="">{autoLabel.length + 2 <= dressWidth ? autoLabel : 'Авто'}</option>
          <option value="undressed">Голый: нижнее бельё</option>
          <option value="naked">Голый</option>
          {'allow_genitals_toggle' in char.prefs && (
            <option value="naked_aroused">Голый (Возб.)</option>
          )}
          <option value="loadout">Loadout</option>
          {stat?.roles.filter(([role]) => role !== 'Silicon').map(([role]) =>
            <option key={role} value={role}>{role}</option>)}
        </select>,
      );
    }
    return out;
  };

  // ---- crumbs and [ BACK ] on the tab row
  const crumbs = (label: string) => {
    const seg: [string, (() => void) | null][] = [
      ['ПЕРСОНАЖ', () => setSection(null)],
      [NAME || 'ФАЙЛ', () => setSection(null)],
      [label, null],
    ];
    const room = cols - 1 - tabsEnd(cols) - 1 - 12;
    const width = () => seg.map((s) => s[0]).join(' / ').length;
    while (seg.length > 1 && width() > room) {
      seg.shift();
    }
    const fits = width() <= room;
    let x = cols - 1 - (fits ? width() : 0);
    const out: ReactNode[] = [
      <Key
        key="back"
        x={x - (fits ? 12 : 9)}
        y={2}
        label="[ НАЗАД ]"
        onClick={() => setSection(null)}
      />,
    ];
    if (fits) {
      seg.forEach(([lab, go], i) => {
        const last = i === seg.length - 1;
        out.push(
          <Put
            key={`c${i}`}
            x={x}
            y={2}
            cls={last ? '' : 'dim'}
            hoverCls={go && !last ? '' : undefined}
            onClick={go && !last ? go : undefined}
          >
            {lab}
          </Put>,
        );
        x += lab.length;
        if (!last) {
          out.push(
            <Put key={`s${i}`} x={x} y={2} cls="faint">
              {' / '}
            </Put>,
          );
          x += 3;
        }
      });
    }
    return out;
  };

  // ---- a section open
  if (section && char) {
    const label = SECTIONS.find((s) => s[0] === section)![1];
    const full = section === 'traits' || narrow;
    const pw = full ? 0 : Math.min(40, Math.floor(cols * 0.3));
    const ex = full ? 0 : pw + 1;
    const ew = cols - ex;
    const box: CellBox = { x: ex, y: TOP + 1, w: ew, h: h - 1 };
    let editor: ReactNode = null;
    if (section === 'body') {
      editor = stat?.categories ? (
        <AppearanceEditor key={char.slot} box={box} group={group} setGroup={setGroup}>
          <BodyEditor {...box} y={box.y + 2} h={box.h - 2} />
        </AppearanceEditor>
      ) : <BodyEditor {...box} />;
    } else if (section === 'roles') {
      editor = <RolesEditor {...box} />;
    } else if (section === 'traits') {
      editor = <TraitsEditor {...box} />;
    } else {
      editor = <KitEditor {...box} />;
    }
    return (
      <>
        {crumbs(label)}
        {!full && (
          <Frame x={0} y={TOP} w={pw} h={h} title={pad(NAME, pw - 6).trimEnd()}>
            {preview(2, TOP + 1.5, pw - 4, h - 5.5)}
          </Frame>
        )}
        <Frame x={ex} y={TOP} w={ew} h={h} title={label} />
        {editor}
      </>
    );
  }

  // ---- the file
  const pw = Math.min(40, Math.floor(cols * 0.3));
  const py = TOP + 3; // Frame title, character selector and divider.
  const ph = h - 6.5;

  // Keep overflowing summaries inside their own frames.
  const rowArea = (left: number, top: number, width: number, height: number) => ({
    position: 'absolute' as const,
    left: left * cw,
    top: top * ch,
    width: width * cw,
    height: height * ch,
    overflowY: 'auto' as const,
    overflowX: 'hidden' as const,
  });
  const x = pw + 1;
  const w = cols - x;
  const gx = x + 2;
  const gw = Math.floor((w - 5) / 2);
  const gy = TOP + 4;
  const gh = Math.floor((h - 5) / 2);
  const compact = gh < 6 || gw < 30;
  const nameLines = wrap(NAME, Math.max(1, w - 20));
  // Tall cells leave a blank row under the title, as the mockup does.
  const inset = gh >= 9 ? 2 : 1;

  const body = char ? identity(char) : null;
  const cell = (
    i: number,
    [sec, title]: [CharSection, string],
    fill: (cx: number, cy: number, cw: number, rh: number) => ReactNode,
  ) => {
    const cx = gx + (i % 2) * (gw + 1);
    const cy = gy + Math.floor(i / 2) * gh;
    return (
      <span key={sec}>
        <Frame x={cx} y={cy} w={gw} h={gh} title={title} dim />
        <Key
          x={cx + gw - EDIT.length - 2}
          y={cy}
          label={EDIT}
          cls=""
          bg
          onClick={() => setSection(sec)}
        />
        {fill(cx + 3, cy + inset, gw - 6, gh - 1 - inset)}
      </span>
    );
  };

  function identity(c: CharData) {
    const p = c.prefs;
    const voice = nameOf(cat, 'voice_pack', p.voice_pack);
    const lines: [string, string][] = [
      ['ВИД', nameOf(cat, 'species', p.species)],
      ['ВОЗРАСТ', String(p.age ?? '')],
      ['МЕСТОИМЕНИЯ', nameOf(cat, 'gender', p.gender)],
      ['ГОЛОС', voice.includes(': ') ? voice.split(': ').pop()! : voice],
    ];
    const chips: [string, string][] = [];
    const add = (lab: string, hex: string | null) => {
      if (hex) {
        chips.push([lab, hex]);
      }
    };
    if ('skin_tone' in p) {
      add('КОЖА', namedHex(cat, 'skin_tone', p.skin_tone));
    }
    if ('hairstyle_name' in p && 'hair_color' in p) {
      add('ВОЛОСЫ', parseHex(p.hair_color));
    }
    if ('feature_mcolor' in p) {
      add('ПОКРОВ', parseHex(p.feature_mcolor));
    }
    if ('feature_ethcolor' in p) {
      add('СВЕЧЕНИЕ', namedHex(cat, 'feature_ethcolor', p.feature_ethcolor));
    }
    if ('eye_color' in p) {
      add('ГЛАЗА', parseHex(p.eye_color));
    }
    return { lines, chips };
  }

  const bodyCell = (cx: number, cy: number, cw: number, rh: number) => {
    if (!body) {
      return null;
    }
    const out: ReactNode[] = [];
    const labelW = Math.max(...body.lines.map(([label]) => label.length)) + 2;
    // Align samples with the text values. On shorter cards use the right column too.
    const chipLabelW = Math.max(0, ...body.chips.map(([label]) => label.length)) + 1;
    const rightX = cw - chipLabelW - 2;
    const room = rh - body.lines.length;
    const split = room < body.chips.length && rightX >= labelW + 4;
    const beside = split && room < Math.ceil(body.chips.length / 2)
      && body.lines.every(([, value]) => labelW + value.length < rightX);
    const valueW = (beside ? rightX - 1 : cw) - labelW;
    body.lines.forEach(([k, v], i) => {
      out.push(
        <Put key={`k${i}`} x={0} y={i} cls="dim">
          {k}
        </Put>,
        <Put key={`v${i}`} x={labelW} y={i}>
          {pad(v, valueW)}
        </Put>,
      );
    });
    body.chips.forEach(([k, hex], i) => {
      const right = beside || (split && i % 2 === 1);
      const y = beside ? i : body.lines.length + (split ? Math.floor(i / 2) : i);
      out.push(
        <Put key={`ck${k}`} x={right ? rightX : 0} y={y} cls="dim">
          {k}
        </Put>,
        <Swatch key={`cs${k}`} x={right ? cw - 2 : labelW} y={y} hex={hex} />,
      );
    });
    return <div style={rowArea(cx, cy, cw + 2, rh)}>{out}</div>;
  };

  const rolesCell = (cx: number, cy: number, cw: number, rh: number) => {
    if (!char) {
      return null;
    }
    const order = stat?.roles.map((r) => r[0]) || Object.keys(char.roles);
    const out: ReactNode[] = [];
    let yy = cy;
    for (let lvl = 3; lvl >= 1 && yy < cy + rh; lvl--) {
      const names = order.filter((r) => char.roles[r] === lvl);
      if (!names.length) {
        continue;
      }
      out.push(
        <Put key={`p${lvl}`} x={cx} y={yy} cls={LEVELS[lvl].cls}>
          {LEVELS[lvl].label}
        </Put>,
      );
      for (const l of wrapMax(names.join(', '), cw - LEVEL_WIDTH, cy + rh - yy)) {
        out.push(
          <Put key={`r${yy}`} x={cx + LEVEL_WIDTH} y={yy} cls={LEVELS[lvl].cls}>
            {l}
          </Put>,
        );
        yy++;
      }
    }
    if (yy === cy) {
      out.push(
        <Put key="any" x={cx} y={cy} cls="dim">
          {'ЛЮБОЕ МЕСТО'}
        </Put>,
      );
    }
    return out;
  };

  const points = () =>
    -(char?.quirks || []).reduce(
      (sum, q) => sum + (quirkOf(cat, q)?.value || 0),
      0,
    );

  const traitsCell = (cx: number, cy: number, cw: number, rh: number) => {
    if (!char) {
      return null;
    }
    const pts = char.quirk_balance ?? points();
    const out: ReactNode[] = char.quirks
      .slice(0, Math.max(0, rh - 2))
      .map((q, i) => {
        const info = quirkOf(cat, q);
        const v = info?.value || 0;
        return (
          <span key={q}>
            <Put x={cx} y={cy + i}>
              {pad(info?.name || q, cw - 5)}
            </Put>
            <RPut x={cx + cw} y={cy + i} cls={v > 0 ? 'amb' : 'dim'}>
              {String(v)}
            </RPut>
          </span>
        );
      });
    if (!char.quirks.length) {
      out.push(
        <Put key="none" x={cx} y={cy} cls="faint">
          {'НЕТ'}
        </Put>,
      );
    }
    if (cat?.quirks?.points_enabled !== false) {
      out.push(
        <Put key="pl" x={cx} y={cy + rh - 1} cls="dim">
          {'ОЧКИ'}
        </Put>,
        <RPut key="pv" x={cx + cw} y={cy + rh - 1} cls={pts ? 'amb' : ''}>
          {String(pts)}
        </RPut>,
      );
    }
    return out;
  };

  const kitCell = (cx: number, cy: number, cw: number, rh: number) => {
    const items = Object.keys(char?.kit || {});
    if (!items.length) {
      return (
        <Put x={cx} y={cy} cls="faint">
          {'НИЧЕГО НЕ УПАКОВАНО'}
        </Put>
      );
    }
    return items.slice(0, rh).map((p, i) => (
      <Put key={p} x={cx} y={cy + i}>
        {pad(kitName(cat, p), cw)}
      </Put>
    ));
  };

  /** Use the full row for the summary when the buttons leave too little room. */
  const compactList = () => {
    if (!char) {
      return null;
    }
    const top = topRole(char, stat);
    const lines: [CharSection, string, string][] = [
      [
        'body',
        'ТЕЛО',
        body
          ? body.lines
              .slice(0, 3)
              .map((l) => l[1])
              .join(', ')
          : '',
      ],
      ['roles', 'РОЛИ', top ? `${top}` : 'Любое место'],
      [
        'traits',
        'ЧЕРТЫ',
        char.quirks.map((q) => quirkOf(cat, q)?.name || q).join(', ') || 'Нет',
      ],
      [
        'kit',
        'СНАРЯЖЕНИЕ',
        Object.keys(char.kit)
          .map((p) => kitName(cat, p))
          .join(', ') || 'Ничего не упаковано',
      ],
    ];
    const first = TOP + 2 + Math.max(1, nameLines.length);
    const room = TOP + h - 1 - first;
    const labelW = Math.max(...lines.map(([, label]) => label.length)) + 1;
    const stacked = w - labelW - EDIT.length - 8 < 24;
    const valueX = stacked ? 2 : 2 + labelW;
    const editX = w - EDIT.length - 5;
    const valueW = stacked ? w - 7 : editX - valueX - 1;
    const entries = lines.map(([sec, label, text]) => ({
      sec, label, text, rows: wrap(text, valueW),
    }));
    const used = entries.reduce(
      (sum, entry) => sum + Number(stacked) + Math.max(1, entry.rows.length), 0,
    );
    const gap = Math.max(
      0,
      Math.min(2, Math.floor((room - used) / (entries.length - 1))),
    );
    let next = 0;
    return (
      <div style={rowArea(x + 1, first, w - 2, room)}>
        {entries.map(({ sec, label, text, rows }) => {
          const yy = next;
          next += Number(stacked) + Math.max(1, rows.length) + gap;
          return (
            <span key={sec}>
              <Put x={2} y={yy} cls="dim">{label}</Put>
              <Put
                x={valueX}
                y={yy + Number(stacked)}
                cls={sec === 'roles' && top ? LEVELS[char.roles[top]].cls : ''}
                title={text}
              >
                {rows.join('\n')}
              </Put>
              <Key
                x={editX}
                y={yy}
                label={EDIT}
                cls=""
                onClick={() => setSection(sec)}
              />
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <Frame x={0} y={TOP} w={pw} h={h} title="ФАЙЛЫ">
        {char && (
          <select
            aria-label="Выбор персонажа"
            data-appearance-controls=""
            className="lt-preview-select"
            style={{
              left: cw,
              top: (TOP + 1) * ch,
              width: (pw - 2) * cw,
              height: ch,
              textAlign: 'left',
            }}
            title={name}
            value={char.slot}
            onChange={(event) =>
              act('char_slot', { slot: Number(event.currentTarget.value) })
            }
          >
            {char.slots.map((profile, index) => {
              const slot = index + 1;
              const label = slot === char.slot ? name : profile;
              return (
                <option key={slot} value={slot}>
                  {`${slot}. ${label?.toUpperCase() || '+ НОВЫЙ ПЕРСОНАЖ'}`}
                </option>
              );
            })}
          </select>
        )}
        <Rule x={1} y={py - 1} w={pw - 2} />
        {ph >= 3 && preview(2, py, pw - 4, ph)}
      </Frame>
      <Frame x={x} y={TOP} w={w} h={h} title="ПЕРСОНАЖ" />
      {!!stat?.categories && w >= 35 && <>
        <Key x={x + w - 19} y={TOP} label="[ ДОСЬЕ ]" bg onClick={() => openAppearance('Досье')} />
        <Key x={x + w - 9} y={TOP} label="[ OOC ]" bg onClick={() => openAppearance('OOC')} />
      </>}
      {!!char && (
        <>
          <Put x={x + 3} y={TOP + (compact ? 1 : 2)}>
            {nameLines.join('\n')}
          </Put>
          <RPut x={x + w - 3} y={TOP + (compact ? 1 : 2)} cls="dim">
            {`СЛОТ ${char.slot} ИЗ ${char.slots.length}`}
          </RPut>
          {compact
            ? compactList()
            : [
                cell(0, SECTIONS[0], bodyCell),
                cell(1, SECTIONS[1], rolesCell),
                cell(2, SECTIONS[2], traitsCell),
                cell(3, SECTIONS[3], kitCell),
              ]}
        </>
      )}
    </>
  );
}
