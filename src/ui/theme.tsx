import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { type TextStyle, useColorScheme } from 'react-native';
import { usePreferences } from '../state/hooks';

/**
 * Design tokens. The look is deliberately quiet: a monochrome base (text-coloured
 * buttons on white or near-black), one accent for the alarm itself (map rings, sliders,
 * switches), and colour for status only. Change the brand here and nowhere else.
 */
const palette = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F4F6',
    surfaceAlt: '#E9E9EE',
    elevated: '#FFFFFF',
    text: '#0E0E12',
    textMuted: '#6C6C78',
    textFaint: '#A5A5B0',
    border: '#E7E7EC',
    primary: '#0E0E12',
    onPrimary: '#FFFFFF',
    accent: '#5B5BD6',
    accentMuted: '#EEEEFC',
    onAccent: '#FFFFFF',
    success: '#1A9A55',
    successMuted: '#E7F6EE',
    warning: '#B25E09',
    warningMuted: '#FCF1E3',
    danger: '#DC3D43',
    dangerMuted: '#FCEBEC',
    mapEarly: '#B25E09',
    overlay: 'rgba(14,14,18,0.38)',
  },
  dark: {
    background: '#0B0B0D',
    surface: '#17171B',
    surfaceAlt: '#212126',
    elevated: '#1B1B20',
    text: '#F3F3F6',
    textMuted: '#9A9AA6',
    textFaint: '#5F5F6B',
    border: '#26262C',
    primary: '#F3F3F6',
    onPrimary: '#0B0B0D',
    accent: '#8D8DF7',
    accentMuted: '#20203B',
    onAccent: '#0B0B0D',
    success: '#3DD68C',
    successMuted: '#11281C',
    warning: '#F2A73A',
    warningMuted: '#2C2112',
    danger: '#FF6B70',
    dangerMuted: '#301618',
    mapEarly: '#F2A73A',
    overlay: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ColorName = keyof (typeof palette)['light'];
export type Colors = Record<ColorName, string>;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
export const radii = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
/** Horizontal page margin. */
export const PAGE = spacing.xl;

const numeric: TextStyle['fontVariant'] = ['tabular-nums'];

export const typography = {
  /** Large thin numbers: distances and radii. */
  hero: { fontSize: 56, lineHeight: 62, fontWeight: '300', letterSpacing: -1.5, fontVariant: numeric },
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.8 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4 },
  number: { fontSize: 28, lineHeight: 34, fontWeight: '400', letterSpacing: -0.6, fontVariant: numeric },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.7, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;
export type TypographyVariant = keyof typeof typography;

export interface Theme {
  dark: boolean;
  colors: Colors;
}

const ThemeContext = createContext<Theme>({ dark: false, colors: palette.light });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const { theme } = usePreferences();
  const dark = theme === 'system' ? system === 'dark' : theme === 'dark';
  const value = useMemo<Theme>(() => ({ dark, colors: dark ? palette.dark : palette.light }), [dark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
