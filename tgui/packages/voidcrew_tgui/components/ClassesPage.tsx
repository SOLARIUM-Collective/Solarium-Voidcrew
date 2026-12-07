import { useState } from 'react';
import { useBackend } from 'tgui/backend';
import { Box, Icon, Input, Stack, Tooltip } from 'tgui-core/components';
import { createSearch } from 'tgui-core/string';

import type { PreferencesMenuData, Quirk } from 'tgui/interfaces/PreferencesMenu/types';
import { useServerPrefs } from 'tgui/interfaces/PreferencesMenu/useServerPrefs';

type ClassEntryProps = {
  disabled?: boolean;
  failTooltip?: string;
  onClick: () => void;
  quirk: Quirk;
  selected: boolean;
};

function ClassEntry(props: ClassEntryProps) {
  const { disabled, failTooltip, onClick, quirk, selected } = props;
  const { description, display_name, icon, name, skill_bonuses } = quirk;
  const displayName = display_name || name;

  const className = 'PreferencesMenu__Quirks__QuirkList__quirk';

  const child = (
    <Box
      className={className}
      onClick={disabled ? undefined : onClick}
      style={{ opacity: disabled ? 0.55 : 1 }}
    >
      <Stack fill g={0}>
        <Stack.Item
          align="center"
          style={{
            minWidth: '15%',
            maxWidth: '15%',
            textAlign: 'center',
          }}
        >
          <Icon color="#333" fontSize={3} name={icon || 'question'} />
        </Stack.Item>

        <Stack.Item
          align="stretch"
          ml={0}
          style={{
            borderRight: '1px solid black',
          }}
        />

        <Stack.Item
          grow
          ml={0}
          style={{
            minWidth: '0%',
          }}
        >
          <Stack vertical fill>
            <Stack.Item
              className={`${className}--${selected ? 'positive' : 'neutral'}`}
              style={{
                borderBottom: '1px solid black',
                padding: '2px',
              }}
            >
              <Stack
                fill
                style={{
                  fontSize: '1.2em',
                }}
              >
                <Stack.Item grow basis="content">
                  <b>{displayName}</b>
                </Stack.Item>

                {selected && (
                  <Stack.Item>
                    <Icon name="check" />
                  </Stack.Item>
                )}
              </Stack>
            </Stack.Item>

            <Stack.Item
              grow
              basis="content"
              mt={0}
              style={{
                padding: '3px',
              }}
            >
              {description}
              {!!skill_bonuses?.length && (
                <Box mt={1} bold>
                  Даёт:{' '}
                  {skill_bonuses
                    .map((bonus) => `${bonus.name} +${bonus.level}`)
                    .join(', ')}
                </Box>
              )}
            </Stack.Item>
          </Stack>
        </Stack.Item>
      </Stack>
    </Box>
  );

  return failTooltip ? <Tooltip content={failTooltip}>{child}</Tooltip> : child;
}

export function ClassesPage(props) {
  const { act, data } = useBackend<PreferencesMenuData>();
  const serverData = useServerPrefs();

  const classInfo = serverData?.astramilitarum_classes?.class_info || {};
  const classKeys = Object.keys(classInfo);

  const [searchQuery, setSearchQuery] = useState('');

  if (!serverData) {
    return;
  }

  if (!serverData.astramilitarum_classes) {
    return <Box>Классы недоступны.</Box>;
  }

  const selectedKey =
    classKeys.find((key) => data.selected_quirks.includes(key)) || null;
  const selectedQuirk = selectedKey ? classInfo[selectedKey] : null;
  const classSearch = createSearch(
    searchQuery,
    (quirk: Quirk) => quirk.display_name || quirk.name,
  );

  function selectClass(quirk: Quirk) {
    act('set_astramilitarum_class', { quirk: quirk.name });
  }

  const availableClasses = classKeys
    .filter((key) => key !== selectedKey)
    .map((key) => [key, classInfo[key]] as [string, Quirk])
    .filter(([_, quirk]) => classSearch(quirk))
    .sort(([_, quirkA], [__, quirkB]) => quirkA.name.localeCompare(quirkB.name));

  return (
    <Stack fill>
      <Stack.Item basis="50%">
        <Stack vertical fill align="center">
          <Stack.Item>
            <Box as="b" fontSize="1.6em">
              Доступные классы
            </Box>
          </Stack.Item>

          <Stack.Item>
            <Input
              placeholder="Поиск классов..."
              width="200px"
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </Stack.Item>

          <Stack.Item
            grow
            className="PreferencesMenu__Quirks__QuirkList"
            width="100%"
          >
            {availableClasses.length ? (
              availableClasses.map(([key, quirk]) => {
                const disallowed = data.species_disallowed_quirks.includes(
                  quirk.name,
                );

                return (
                  <ClassEntry
                    key={key}
                    quirk={quirk}
                    selected={false}
                    disabled={disallowed}
                    failTooltip={
                      disallowed
                        ? 'Этот класс несовместим с выбранной расой.'
                        : undefined
                    }
                    onClick={() => selectClass(quirk)}
                  />
                );
              })
            ) : (
              <Box p={2}>Классы не найдены.</Box>
            )}
          </Stack.Item>
        </Stack>
      </Stack.Item>

      <Stack.Item align="center">
        <Icon name="exchange-alt" size={1.5} ml={2} mr={2} />
      </Stack.Item>

      <Stack.Item basis="50%">
        <Stack vertical fill align="center">
          <Stack.Item>
            <Box as="b" fontSize="1.6em">
              Текущий класс
            </Box>
          </Stack.Item>

          <Stack.Item p={1.5} />

          <Stack.Item
            grow
            className="PreferencesMenu__Quirks__QuirkList"
            width="100%"
          >
            {selectedKey && selectedQuirk ? (
              <ClassEntry
                quirk={selectedQuirk}
                selected
                onClick={() => selectClass(selectedQuirk)}
              />
            ) : (
              <Box p={2}>Класс не выбран. Выберите класс слева.</Box>
            )}
          </Stack.Item>

          <Stack.Item>
            <Box mt={1} textAlign="center">
              Активен только один класс. Нажмите на текущий класс, чтобы снять
              его.
            </Box>
            <Box mt={1} textAlign="center">
              Класс даёт +3 к профильному навыку и +1 к дополнительному. Бонусы
              временные: они не сохраняются между раундами и не учитываются в
              штрафе опыта.
            </Box>
            <Box mt={1} textAlign="center">
              Капитаны кораблей дополнительно получают Лидерство +3 и Стрельбу
              +1 независимо от выбранного класса.
            </Box>
            <Box mt={1} textAlign="center">
              Кнопки Лидерства находятся в верхней левой панели действий.
              Эффекты действуют только на членов своего экипажа.
            </Box>
          </Stack.Item>
        </Stack>
      </Stack.Item>
    </Stack>
  );
}
