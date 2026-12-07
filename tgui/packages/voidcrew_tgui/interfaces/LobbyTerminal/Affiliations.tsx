import { useState } from 'react';
import nanotrasen from '../../assets/factions/bg-nanotrasen.svg';
import syndicate from '../../assets/factions/bg-syndicate.svg';
import independent from '../../assets/factions/bg-inteq.svg';
import pirate from '../../assets/factions/bg-pirate.svg';
import { Btn, Frame, Put, TOP, useGrid } from './term';
import type { ShipFaction, ShipSubfaction } from './types';

const emblems: Record<string, string> = { nanotrasen, syndicate, independent, pirate };

export function Affiliations(props: {
  factions: ShipFaction[];
  onSelect: (faction: ShipFaction, subfaction: ShipSubfaction) => void;
}) {
  const { cols, rows, cw, ch } = useGrid();
  const [selected, setSelected] = useState('');
  const faction = props.factions.find((entry) => entry.id === selected);
  const subX = Math.max(26, Math.floor(cols * 0.32));
  const logoX = Math.max(subX + 28, Math.floor(cols * 0.64));
  const logoBelow = cols - logoX < 20;
  const logoLeft = logoBelow ? 3 : logoX;
  const logoWidth = logoBelow ? Math.min(30, cols - 6) : cols - logoX - 3;
  const logoHeight = Math.max(0, Math.min(10, rows - TOP - 20));
  const logoY = logoBelow ? TOP + 14 : TOP + (rows - TOP - 1 - logoHeight) / 2;
  return (
    <>
      <Frame x={0} y={TOP} w={cols} h={rows - TOP - 1} title="ФРАКЦИЯ / ПОДФРАКЦИЯ" />
      <Put x={3} y={TOP + 2} cls="dim">ФРАКЦИЯ</Put>
      <Put x={subX} y={TOP + 2} cls="dim">ПОДФРАКЦИЯ</Put>
      {props.factions.map((entry, i) => (
        <Btn key={entry.id} x={3} y={TOP + 4 + i * 2}
          label={entry.name} lit={selected === entry.id}
          onClick={() => setSelected(entry.id)} />
      ))}
      {faction?.subfactions.map((entry, i) => (
        <Btn key={entry.id} x={subX} y={TOP + 4 + i * 2}
          label={`${entry.name} (${entry.prefix})`}
          onClick={() => props.onSelect(faction, entry)} />
      ))}
      {faction && emblems[faction.id] && logoHeight >= 3 && (
        <img src={emblems[faction.id]} alt={`${faction.name} emblem`}
          style={{ position: 'absolute', left: logoLeft * cw, top: logoY * ch,
            width: logoWidth * cw, height: logoHeight * ch, objectFit: 'contain',
            filter: 'brightness(0) saturate(100%) invert(88%) sepia(38%) saturate(700%) hue-rotate(95deg)',
            pointerEvents: 'none' }} />
      )}
      <Put x={3} y={rows - 4} cls="dim">Выберите фракцию, затем подфракцию.</Put>
    </>
  );
}
