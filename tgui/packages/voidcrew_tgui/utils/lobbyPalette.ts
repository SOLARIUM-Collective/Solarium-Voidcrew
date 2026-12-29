import { Color } from 'tgui-core/color';

export const lobbySchemes: Record<string, { name: string; color?: string }> = {
  green: { name: 'Зелёная', color: '#7effbf' },
  amber: { name: 'Янтарная', color: '#ffce62' },
  syndicate: { name: 'Синдикат', color: '#ff7179' },
  blue: { name: 'Голубая', color: '#79d5ff' },
  white: { name: 'Белая', color: '#f3f5f7' },
  pink: { name: 'Розовая', color: '#ff9bda' },
  orange: { name: 'Оранжевая', color: '#ff9649' },
  custom: { name: 'Своя' },
};

// Keep dark custom colours legible on the CRT without changing the saved colour.
function readable(color: Color) {
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  if (luma >= 145) return color;
  return Color.lerp(color, new Color(255, 255, 255), (145 - luma) / (255 - luma));
}

export function lobbyPalette(theme = 'green', custom?: string) {
  const hex = theme === 'custom'
    ? custom?.match(/^#?([a-f0-9]{6})$/i)?.[1]
    : undefined;
  const selected = hex ? `#${hex}` : lobbySchemes[theme]?.color;
  const original = !selected || selected.toLowerCase() === lobbySchemes.green.color;
  const color = readable(Color.fromHex(selected || '#7effbf'));
  const tint = (amount: number, green: string) =>
    original ? green : color.darken(100 - amount).toString();

  // Preserve the original hand-tuned greens. Other schemes use the same tone hierarchy.
  return {
    '--lt-ph': tint(100, '#7effbf'),
    '--lt-rgb': [color.r, color.g, color.b].map(Math.round).join(','),
    '--lt-dim': tint(84, '#68c59c'),
    '--lt-faint': tint(72, '#599f82'),
    '--lt-bg': tint(7, '#07130d'),
    '--lt-center': tint(12, '#0c2018'),
    '--lt-edge': tint(4, '#040a07'),
    '--lt-border': tint(23, '#1d3a2e'),
    '--lt-outline': tint(8, '#0a1410'),
    '--lt-accent': tint(90, '#75e2b0'),
    '--lt-rule': tint(30, '#234c3e'),
    '--lt-hover': tint(24, '#193d31'),
    '--lt-plan': tint(60, '#3f9a76'),
    '--lt-plan-faded': tint(39, '#2b6450'),
    '--lt-glass-faded': tint(27, '#1d4636'),
  };
}
