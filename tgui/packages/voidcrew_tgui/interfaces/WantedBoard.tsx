/**
 * The wanted board on a trader outpost's concourse (bounty_outpost.dm, P6).
 * Read-only wanted posters: the mugshot, name, what they're wanted for,
 * where they were seen and the reward. Mugshots come in the static data.
 */
import { Box, Section, Stack } from 'tgui-core/components';
import { formatMoney } from 'tgui-core/format';

import { useBackend } from '../backend';
import { Window } from '../layouts';

type Entry = {
  id: string;
  name: string;
  alias: string | null;
  tier_level: number;
  // "Wanted alive", "Wanted dead or alive" or "Wanted dead"
  terms: string;
  crime: string | null;
  reward: number;
  vouchers?: number;
  place: string;
  reputation_gain?: number;
};

type Data = {
  entries: Entry[];
  mugshots: Record<string, string>;
};

const tierColor = (level: number) =>
  level >= 3 ? 'bad' : level === 2 ? 'average' : 'label';

/** The poster's heading: MOST WANTED for tier 3, WANTED for the rest */
const heading = (level: number) => (level >= 3 ? 'ОСОБО ОПАСЕН' : 'РОЗЫСК');

function voucherWord(count: number) {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return 'торговых ваучеров';
  if (last === 1) return 'торговый ваучер';
  if (last >= 2 && last <= 4) return 'торговых ваучера';
  return 'торговых ваучеров';
}

const WantedCard = (props: { entry: Entry; mugshot?: string }) => {
  const { entry, mugshot } = props;
  const vouchers = entry.vouchers ?? 0;
  const color = tierColor(entry.tier_level);
  return (
    <Section
      title={
        <Stack>
          <Stack.Item grow minWidth={0} color={color}>
            {entry.name}
            {entry.alias ? ` "${entry.alias}"` : ''}
          </Stack.Item>
          <Stack.Item shrink={0} nowrap bold color="gold">
            {formatMoney(entry.reward)} кр.
            {vouchers > 0 ? ` + ${vouchers} ${voucherWord(vouchers)}` : ''}
          </Stack.Item>
        </Stack>
      }
    >
      <Stack>
        <Stack.Item>
          {mugshot ? (
            <img
              src={mugshot}
              width={64}
              height={64}
              style={{ imageRendering: 'pixelated' }}
            />
          ) : (
            <Box
              width="64px"
              height="64px"
              backgroundColor="rgba(0, 0, 0, 0.3)"
              textAlign="center"
              lineHeight="64px"
              color="label"
            >
              ?
            </Box>
          )}
        </Stack.Item>
        <Stack.Item grow>
          <Box bold color={color}>
            {heading(entry.tier_level)}
          </Box>
          <Box>
            {entry.terms}
            {entry.crime ? ` за ${entry.crime}` : ''}.
          </Box>
          <Box color="label">{entry.place}.</Box>
          {(entry.reputation_gain ?? 0) > 0 && (
            <Box bold color="teal">
              Репутация +{entry.reputation_gain}
            </Box>
          )}
        </Stack.Item>
      </Stack>
    </Section>
  );
};

export const WantedBoard = (props) => {
  const { data } = useBackend<Data>();
  const { entries = [], mugshots = {} } = data;

  return (
    <Window width={420} height={520}>
      <Window.Content scrollable>
        {entries.length === 0 ? (
          <Box color="label">Сейчас никто не в розыске.</Box>
        ) : (
          entries.map((entry) => (
            <WantedCard
              key={entry.id}
              entry={entry}
              mugshot={mugshots[entry.id]}
            />
          ))
        )}
      </Window.Content>
    </Window>
  );
};
