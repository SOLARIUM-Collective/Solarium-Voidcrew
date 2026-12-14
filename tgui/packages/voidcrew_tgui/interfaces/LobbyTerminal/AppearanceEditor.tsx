import { type ReactNode, useState } from 'react';
import { features as erpFeatures } from 'solarium_erp';
// SOLARIUM EDIT: the optional private package supplies the anatomy panels.
import { AugmentsEditor, MarkingsEditor } from 'solarium_tgui';
import { useBackend } from 'tgui/backend';
import { features } from 'tgui/interfaces/PreferencesMenu/preferences/features';
import { useGrid } from './term';
import { BODY_KEYS, type CellBox, type LobbyData } from './types';
import { nameOf, usePrefsCatalog } from './usePrefsCatalog';
import './appearance.scss';

const groups = ['Основное', 'Голова', 'Тело', 'Анатомия', 'Досье', 'OOC', 'Синтетик', 'Аккаунт'] as const;
export type AppearanceGroup = (typeof groups)[number];

function groupOf(key: string, category: string): AppearanceGroup | undefined {
  if (category === 'silicon_preferences' || key.startsWith('silicon_')) return 'Синтетик';
  if (category === 'ooc_preferences' || /^(erp_status|erp_free_use)/.test(key)) return 'OOC';
  if (category === 'character_basics' || /flavor|lore|headshot|record|custom_(species|taste|smell)|background_info|exploitable/.test(key)) return 'Досье';
  if (['hairstyle_name', 'hair_color', 'hair_gradient', 'hair_gradient_color',
    'facial_style_name', 'facial_hair_color', 'eye_color'].includes(key)) return 'Голова';
  if (!(key in erpFeatures) && !key.startsWith('feature_') && category !== 'secondary_features') return;
  if ((BODY_KEYS as readonly string[]).includes(key)) return;
  if (/genital|penis|vagina|breast|testicle|anus|butt|belly|womb|clitoris|sheath|foreskin|erect|lust|potency|cum|nipple|balls|pregnan|lactat/.test(key)) return 'Анатомия';
  if (/ear|horn|snout|head|eye|antenna|hair|frill|mandible|teeth|tongue|jaw|cap|face|muzzle/.test(key)) return 'Голова';
  return 'Тело';
}

type Spec = { choices?: (string | number)[]; minimum?: number; maximum?: number; step?: number; maximum_length?: number };

export function AppearanceEditor({ box, group, setGroup, children }: {
  box: CellBox; group: AppearanceGroup; setGroup: (group: AppearanceGroup) => void; children: ReactNode;
}) {
  const { data, act } = useBackend<LobbyData>();
  const { cw, ch } = useGrid();
  const catalog = usePrefsCatalog();
  const [anatomySection, setAnatomySection] = useState<'genitals' | 'markings' | 'organs'>();
  const anatomy = group === 'Анатомия';
  const selectGroup = (next: AppearanceGroup) => {
    if (next !== group) setAnatomySection(undefined);
    setGroup(next);
  };
  const char = data.char!;
  const categories = data.char_static?.categories || {};
  const account = group === 'Аккаунт';
  const entries = Object.entries(account ? char.account || {} : char.prefs)
    .filter(([key]) => key !== 'solarium_markings')
    .filter(([key]) => account || groupOf(key, categories[key]) === group ||
      (group === 'Голова' && ['allow_mismatched_parts_toggle', 'allow_emissives_toggle'].includes(key)))
    .sort(([a], [b]) => Number(b.startsWith('allow_') || b === 'master_erp_pref') -
      Number(a.startsWith('allow_') || a === 'master_erp_pref') ||
      (features[a]?.name || a).localeCompare(features[b]?.name || b));
  const save = (key: string, value: unknown) =>
    act(account ? 'char_account_set' : 'char_set', { key, value, slot: char.slot });

  function field(key: string, value: any, label: string) {
    const spec = catalog?.[key] as Spec | undefined;
    if (Array.isArray(spec?.choices)) {
      return <select aria-label={label} value={String(value)} onChange={e => {
        const choice = spec.choices?.find(v => String(v) === e.target.value);
        if (choice !== undefined) save(key, choice);
      }}>{spec.choices.map(choice => <option key={choice} value={choice}>{nameOf(catalog, key, choice)}</option>)}</select>;
    }
    if (spec?.minimum !== undefined || spec?.maximum_length !== undefined) {
      if (spec.minimum !== undefined) return <input key={String(value)} aria-label={label} type="number"
        defaultValue={value} min={spec.minimum} max={spec.maximum} step={spec.step || 1}
        onBlur={e => { if (e.target.value && e.target.validity.valid && e.target.valueAsNumber !== value) save(key, e.target.valueAsNumber); }} />;
      return <textarea key={String(value)} aria-label={label} defaultValue={value} maxLength={spec.maximum_length}
        onBlur={e => { if (e.target.value !== value) save(key, e.target.value); }} />;
    }
    const channel = (channelValue: unknown, index?: number) => {
      const title = index === undefined ? label : label + ' · ' + ['Основной', 'Второй', 'Третий'][index];
      const write = (next: unknown) => save(key, index === undefined ? next : value.map((v, i) => i === index ? next : v));
      return typeof channelValue === 'string'
        ? <input key={title} title={title} aria-label={title} type="color" value={channelValue.startsWith('#') ? channelValue : '#' + channelValue} onChange={e => write(e.target.value)} />
        : <input key={title} title={title} aria-label={title} type="checkbox" checked={!!channelValue} onChange={e => write(e.target.checked)} />;
    };
    if (Array.isArray(value)) return value.map(channel);
    if (typeof value === 'string' && !/^#?[0-9a-f]{6}$/i.test(value))
      return <input key={value} aria-label={label} defaultValue={value} onBlur={e => { if (e.target.value !== value) save(key, e.target.value); }} />;
    return channel(value);
  }

  return <>
    <div className="lt-appearance" data-appearance-controls="" style={{
      left: (box.x + 1) * cw, top: box.y * ch, width: (box.w - 2) * cw,
      height: (group === 'Основное' ? 2 : box.h - 1) * ch,
    }}>
      <nav aria-label="Группы настроек">
        {box.w >= 76 ? groups.map(g =>
          <button key={g} aria-pressed={g === group} onClick={() => selectGroup(g)}>{g}</button>
        ) : <select aria-label="Группа настроек" value={group} onChange={e => selectGroup(e.target.value as AppearanceGroup)}>
          {groups.map(g => <option key={g}>{g}</option>)}
        </select>}
      </nav>
      {anatomy && <nav className="lt-anatomy-nav" aria-label="Разделы анатомии">
        <button type="button" aria-pressed={anatomySection === 'genitals'} onClick={() => setAnatomySection('genitals')}>
          Genitals
        </button>
        <button type="button" aria-pressed={anatomySection === 'markings'} onClick={() => setAnatomySection('markings')}>
          Markings
        </button>
        <button type="button" aria-pressed={anatomySection === 'organs'} onClick={() => setAnatomySection('organs')}>
          Organs/Augmentation
        </button>
      </nav>}
      {anatomy && anatomySection === 'markings' && <MarkingsEditor />}
      {anatomy && anatomySection === 'organs' && <AugmentsEditor />}
      {group !== 'Основное' && (!anatomy || anatomySection === 'genitals') && <div className="lt-appearance-fields" key={group}>
        {(!catalog || !entries.length) && <p>{catalog ? 'Нет доступных параметров' : 'Загрузка параметров…'}</p>}
        {catalog && entries.map(([key, value]) => {
          const feature = erpFeatures[key] || features[key];
          const label = feature?.name || key.replaceAll('_', ' ');
          return <div className="lt-appearance-field" key={key} title={feature?.description}>
            <div>{label}</div><div>{field(key, value, label)}</div>
          </div>;
        })}
      </div>}
    </div>
    {group === 'Основное' && children}
  </>;
}
