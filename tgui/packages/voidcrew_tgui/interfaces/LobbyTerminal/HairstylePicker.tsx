import { useState } from 'react';
import { useBack } from './nav';
import { useGrid } from './term';
import type { CellBox } from './types';
import { stepChoice } from './usePrefsCatalog';

type HairstylePickerProps = {
  box: CellBox;
  onClose: () => void;
  choices: { value: string; name: string; icon?: string }[];
  value: string;
  color?: string;
  onSelect: (value: string) => void;
  onColorChange: (color: string) => void;
};

export function HairstylePicker({
  box,
  onClose,
  choices,
  value,
  color,
  onSelect,
  onColorChange,
}: HairstylePickerProps) {
  useBack(onClose);
  const { cw, ch } = useGrid();
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const visible = choices.filter(choice => choice.name.toLocaleLowerCase().includes(query));
  const selected = choices.find(choice => choice.value === value);
  const step = (direction: number) =>
    onSelect(stepChoice(visible.map(choice => choice.value), value, direction));

  return (
    <section
      className="lt-appearance lt-hair-picker"
      data-appearance-controls=""
      aria-label="Волосы"
      style={{
        left: (box.x + 1) * cw,
        top: box.y * ch,
        width: (box.w - 2) * cw,
        height: (box.h - 1) * ch,
      }}
    >
      <div className="lt-hair-title">ВОЛОСЫ{selected && ' · ' + selected.name}</div>
        <div className="lt-hair-toolbar">
          <input
            type="search"
            aria-label="Поиск по названию"
            placeholder="Поиск по названию"
            value={search}
            onChange={event => setSearch(event.currentTarget.value)}
          />
          {color !== undefined && (
            <input
              type="color"
              aria-label="Цвет волос"
              value={color.startsWith('#') ? color : '#' + color}
              onChange={event => onColorChange(event.currentTarget.value)}
            />
          )}
          <button type="button" aria-label="Предыдущая причёска" disabled={!visible.length} onClick={() => step(-1)}>‹</button>
          <button type="button" aria-label="Следующая причёска" disabled={!visible.length} onClick={() => step(1)}>›</button>
          <button type="button" aria-label="Закрыть" onClick={onClose}>×</button>
        </div>
        {visible.length ? (
          <div className="lt-hair-grid">
            {visible.map(choice => (
              <button
                type="button"
                key={choice.value}
                title={choice.name}
                aria-label={choice.name}
                aria-pressed={choice.value === value}
                onClick={() => onSelect(choice.value)}
              >
                {choice.icon
                  ? <i className={`preferences32x32 ${choice.icon}`} aria-hidden="true" />
                  : choice.name}
              </button>
            ))}
          </div>
        ) : <p role="status">Причёски не найдены</p>}
    </section>
  );
}
