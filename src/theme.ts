export type ThemeMode = 'system' | 'light' | 'dark';
export type PaletteId = 'forest' | 'ocean' | 'teal' | 'amber' | 'terracotta' | 'graphite';

export interface SchedulerPaletteOption {
  id: PaletteId;
  label: string;
  swatch: string;
}

export const SCHEDULER_PALETTE_OPTIONS: SchedulerPaletteOption[] = [
  { id: 'forest', label: 'Forest', swatch: '#2E6A45' },
  { id: 'ocean', label: 'Ocean', swatch: '#315F8C' },
  { id: 'teal', label: 'Teal', swatch: '#006B5F' },
  { id: 'amber', label: 'Amber', swatch: '#6D5300' },
  { id: 'terracotta', label: 'Terracotta', swatch: '#A44731' },
  { id: 'graphite', label: 'Graphite', swatch: '#41464D' },
];

interface PaletteAccents {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
}

function getPaletteAccents(id: PaletteId, dark: boolean): PaletteAccents {
  switch (id) {
    case 'ocean':
      return dark
        ? {
            primary: '#A4C9F0', onPrimary: '#17324B', primaryContainer: '#294B69', onPrimaryContainer: '#D8EAFA',
            secondary: '#B8CADB', onSecondary: '#243746', secondaryContainer: '#394F61', onSecondaryContainer: '#D6E5F2',
            tertiary: '#9ED4D7', onTertiary: '#00373A', tertiaryContainer: '#004F53', onTertiaryContainer: '#B6ECEF',
          }
        : {
            primary: '#315F8C', onPrimary: '#FFFFFF', primaryContainer: '#D4E6F7', onPrimaryContainer: '#0D1D2F',
            secondary: '#496981', onSecondary: '#FFFFFF', secondaryContainer: '#D5E8F1', onSecondaryContainer: '#10212B',
            tertiary: '#22666A', onTertiary: '#FFFFFF', tertiaryContainer: '#B6ECEF', onTertiaryContainer: '#002021',
          };
    case 'teal':
      return dark
        ? {
            primary: '#80D5C4', onPrimary: '#00382F', primaryContainer: '#005144', onPrimaryContainer: '#9CF2DF',
            secondary: '#B0CCC4', onSecondary: '#203732', secondaryContainer: '#354C45', onSecondaryContainer: '#D0E8DF',
            tertiary: '#AFCBCB', onTertiary: '#1C3535', tertiaryContainer: '#324B4B', onTertiaryContainer: '#CAE7E6',
          }
        : {
            primary: '#006B5F', onPrimary: '#FFFFFF', primaryContainer: '#9CF2DF', onPrimaryContainer: '#00201B',
            secondary: '#4B635C', onSecondary: '#FFFFFF', secondaryContainer: '#D0E8DF', onSecondaryContainer: '#0A211B',
            tertiary: '#456364', onTertiary: '#FFFFFF', tertiaryContainer: '#CAE7E6', onTertiaryContainer: '#062020',
          };
    case 'amber':
      return dark
        ? {
            primary: '#E8C66D', onPrimary: '#352900', primaryContainer: '#564310', onPrimaryContainer: '#F8E6A9',
            secondary: '#D1C49E', onSecondary: '#352F1F', secondaryContainer: '#4D442E', onSecondaryContainer: '#EDE1C2',
            tertiary: '#E0C2A5', onTertiary: '#3E2D1C', tertiaryContainer: '#58432E', onTertiaryContainer: '#F9DEBF',
          }
        : {
            primary: '#6D5300', onPrimary: '#FFFFFF', primaryContainer: '#F2E5B7', onPrimaryContainer: '#241A00',
            secondary: '#625B43', onSecondary: '#FFFFFF', secondaryContainer: '#EDE1C2', onSecondaryContainer: '#1F1B0D',
            tertiary: '#76573A', onTertiary: '#FFFFFF', tertiaryContainer: '#F9DEBF', onTertiaryContainer: '#2B1708',
          };
    case 'terracotta':
      return dark
        ? {
            primary: '#FFB4A0', onPrimary: '#5E1A0A', primaryContainer: '#783321', onPrimaryContainer: '#FFDBD1',
            secondary: '#E6C0AC', onSecondary: '#422B20', secondaryContainer: '#5A4133', onSecondaryContainer: '#F2DED0',
            tertiary: '#E6C083', onTertiary: '#402D08', tertiaryContainer: '#58421C', onTertiaryContainer: '#FFE1AE',
          }
        : {
            primary: '#A44731', onPrimary: '#FFFFFF', primaryContainer: '#F2DED0', onPrimaryContainer: '#38140D',
            secondary: '#765648', onSecondary: '#FFFFFF', secondaryContainer: '#F3E3D7', onSecondaryContainer: '#2D1C13',
            tertiary: '#705425', onTertiary: '#FFFFFF', tertiaryContainer: '#FFE1AE', onTertiaryContainer: '#281900',
          };
    case 'graphite':
      return dark
        ? {
            primary: '#C3CAD3', onPrimary: '#252B33', primaryContainer: '#3C444E', onPrimaryContainer: '#E1E7EE',
            secondary: '#C2C9D0', onSecondary: '#292F35', secondaryContainer: '#3F464E', onSecondaryContainer: '#E5E8EC',
            tertiary: '#B9CCD0', onTertiary: '#223236', tertiaryContainer: '#37484D', onTertiaryContainer: '#D5E8EB',
          }
        : {
            primary: '#41464D', onPrimary: '#FFFFFF', primaryContainer: '#E5E8EC', onPrimaryContainer: '#1B2027',
            secondary: '#535D68', onSecondary: '#FFFFFF', secondaryContainer: '#DFE4EA', onSecondaryContainer: '#1A232C',
            tertiary: '#4C6267', onTertiary: '#FFFFFF', tertiaryContainer: '#D5E8EB', onTertiaryContainer: '#14252A',
          };
    case 'forest':
    default:
      return dark
        ? {
            primary: '#96D5A9', onPrimary: '#00391C', primaryContainer: '#12512E', onPrimaryContainer: '#B1F1C5',
            secondary: '#B7CBBD', onSecondary: '#243529', secondaryContainer: '#3A4B3F', onSecondaryContainer: '#D3E8D8',
            tertiary: '#A0CFD7', onTertiary: '#00363D', tertiaryContainer: '#1E4D54', onTertiaryContainer: '#BBEBF2',
          }
        : {
            primary: '#2E6A45', onPrimary: '#FFFFFF', primaryContainer: '#B0F1C2', onPrimaryContainer: '#00210F',
            secondary: '#516356', onSecondary: '#FFFFFF', secondaryContainer: '#D3E8D8', onSecondaryContainer: '#102016',
            tertiary: '#206480', onTertiary: '#FFFFFF', tertiaryContainer: '#C2E8FF', onTertiaryContainer: '#001E2C',
          };
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  const n = parseInt(cleaned, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(neutral: string, target: string, amount: number): string {
  const [r1, g1, b1] = hexToRgb(neutral);
  const [r2, g2, b2] = hexToRgb(target);
  const r = Math.round(r1 + (r2 - r1) * amount);
  const g = Math.round(g1 + (g2 - g1) * amount);
  const b = Math.round(b1 + (b2 - b1) * amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function applySchedulerTheme(dark: boolean, palette: PaletteId, fontScale: number) {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.setProperty('--app-font-scale', String(Math.max(0.85, Math.min(1.3, fontScale))));

  const accent = getPaletteAccents(palette, dark);
  const isForest = palette === 'forest' || !SCHEDULER_PALETTE_OPTIONS.some((p) => p.id === palette);
  const tinted = (neutral: string) => (isForest ? neutral : lerpHex(neutral, accent.primary, 0.07));

  const vars: Record<string, string> = {
    '--md-primary': accent.primary,
    '--md-on-primary': accent.onPrimary,
    '--md-primary-container': accent.primaryContainer,
    '--md-on-primary-container': accent.onPrimaryContainer,
    '--md-secondary': accent.secondary,
    '--md-on-secondary': accent.onSecondary,
    '--md-secondary-container': accent.secondaryContainer,
    '--md-on-secondary-container': accent.onSecondaryContainer,
    '--md-tertiary': accent.tertiary,
    '--md-on-tertiary': accent.onTertiary,
    '--md-tertiary-container': accent.tertiaryContainer,
    '--md-on-tertiary-container': accent.onTertiaryContainer,
    '--md-background': isForest ? (dark ? '#181C1A' : '#F0F5EE') : tinted(dark ? '#181A19' : '#F4F4F4'),
    '--md-on-background': isForest ? (dark ? '#DEE4E0' : '#181D18') : dark ? '#E4E4E4' : '#191919',
    '--md-surface': isForest ? (dark ? '#101411' : '#F6FBF4') : tinted(dark ? '#111212' : '#FAFAFA'),
    '--md-on-surface': isForest ? (dark ? '#DEE4E0' : '#181D18') : dark ? '#E4E4E4' : '#191919',
    '--md-surface-dim': isForest ? (dark ? '#101411' : '#D6DBD4') : tinted(dark ? '#111212' : '#DBDBDB'),
    '--md-surface-bright': isForest ? (dark ? '#383E3A' : '#F6FBF4') : tinted(dark ? '#383939' : '#FAFAFA'),
    '--md-surface-container-lowest': isForest ? (dark ? '#101411' : '#FFFFFF') : tinted(dark ? '#0C0D0D' : '#FFFFFF'),
    '--md-surface-container-low': isForest ? (dark ? '#181C1A' : '#F0F5EE') : tinted(dark ? '#181A19' : '#F4F4F4'),
    '--md-surface-container': isForest ? (dark ? '#1C211E' : '#EAF0E8') : tinted(dark ? '#1F2020' : '#EEEEEE'),
    '--md-surface-container-high': isForest ? (dark ? '#272B28' : '#E4EAE2') : tinted(dark ? '#282929' : '#E8E8E8'),
    '--md-surface-container-highest': isForest ? (dark ? '#313633' : '#DEE4DC') : tinted(dark ? '#323333' : '#E2E2E2'),
    '--md-on-surface-variant': isForest ? (dark ? '#BDCAC0' : '#414941') : dark ? '#C8C8C8' : '#444444',
    '--md-outline': isForest ? (dark ? '#87948B' : '#707972') : tinted(dark ? '#909090' : '#747474'),
    '--md-outline-variant': isForest ? (dark ? '#3E4941' : '#BFC9C0') : tinted(dark ? '#454545' : '#C6C6C6'),
    '--md-error': dark ? '#FFB4AB' : '#BA1A1A',
    '--md-on-error': dark ? '#690005' : '#FFFFFF',
    '--md-error-container': dark ? '#93000A' : '#FFDAD6',
    '--md-on-error-container': dark ? '#FFDAD6' : '#410002',
  };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }
}
