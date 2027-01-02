import {
  type Feature,
  type FeatureChoiced,
  FeatureColorInput,
} from 'tgui/interfaces/PreferencesMenu/preferences/features/base';
import { ColorBox, Dropdown, Icon } from 'tgui-core/components';

import { lobbySchemes } from '../../utils/lobbyPalette';

function schemeLabel(id: string) {
  const scheme = lobbySchemes[id];
  if (!scheme) return id;
  return (
    <>
      {scheme.color ? (
        <ColorBox color={scheme.color} mr={1} />
      ) : (
        <Icon name="eye-dropper" mr={1} />
      )}
      {scheme.name}
    </>
  );
}

export const lobby_theme: FeatureChoiced = {
  name: 'Лобби · Схема цветов',
  category: 'UI',
  description: 'Меняет цвет терминала в главном меню для всех ваших персонажей.',
  component: ({ serverData, value, handleSetValue }) => (
    <Dropdown
      width="100%"
      selected={value}
      displayText={schemeLabel(value)}
      onSelected={handleSetValue}
      disabled={!serverData}
      options={(serverData?.choices || []).map((id) => ({
        value: id,
        displayText: schemeLabel(id),
      }))}
    />
  ),
};

export const lobby_custom_color: Feature<string> = {
  name: 'Лобби · Цвет терминала',
  category: 'UI',
  description: 'Выберите свой цвет. Тёмные оттенки текста автоматически осветляются для читаемости.',
  component: FeatureColorInput,
};
