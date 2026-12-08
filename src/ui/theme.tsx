import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { type TextStyle, useColorScheme, type ViewStyle } from 'react-native';
import { usePreferences } from '../state/hooks';

/**
 * Design tokens. The look is soft and calm, for people who may be half asleep: a
 * lavender-tinted page with white cards (light), a deep night-violet (dark), one
 * gentle violet for actions and the alarm, pastel tones for status, generous
 * rounding and soft coloured shadows. Change the brand here and nowhere else.
 */
const palette = {
  light: {
    background: '#F6F4FB',
    surface: '#FFFFFF',
    surfaceAlt: '#EEEAF7',
    elevated: '#FFFFFF',
    text: '#2B2840',
    textMuted: '#706B86',
    textFaint: '#ADA8BF',
    border: '#ECE8F3',
    primary: '#7163E8',
    onPrimary: '#FFFFFF',
    accent: '#7163E8',
    accentMuted: '#ECE9FD',
    onAccent: '#FFFFFF',
    success: '#2F9E6F',
    successMuted: '#E3F5EC',
    warning: '#C27A1E',
    warningMuted: '#FCEFDC',
    danger: '#D9506C',
    dangerMuted: '#FCE8EC',
    mapEarly: '#E0A04A',
    /** Pastel bubbles behind icons. */
    blush: '#FDE8E2',
    mint: '#DFF4EA',
    overlay: 'rgba(43,40,64,0.35)',
  },
  dark: {
    background: '#16141F',
    surface: '#201D2C',
    surfaceAlt: '#2B2739',
    elevated: '#252233',
    text: '#EFECF8',
    textMuted: '#A6A0BC',
    textFaint: '#6A6480',
    border: '#2E2A3D',
    primary: '#A99BFF',
    onPrimary: '#16141F',
    accent: '#A99BFF',
    accentMuted: '#2D2850',
    onAccent: '#16141F',
    success: '#73D3A8',
    successMuted: '#18302A',
    warning: '#F0B36A',
    warningMuted: '#33281A',
    danger: '#FF8FA3',
    dangerMuted: '#3A1F28',
    mapEarly: '#F0B36A',
    blush: '#3A2630',
    mint: '#1C3029',
    overlay: 'rgba(0,0,0,0.55)',
  },
} as const;

export type ColorName = keyof (typeof palette)['light'];
export type Colors = Record<ColorName, string>;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
export const radii = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 } as const;
/** Horizontal page margin. */
export const PAGE = spacing.xl;

const numeric: TextStyle['fontVariant'] = ['tabular-nums'];

export const typography = {
  /** Large thin numbers: distances and radii. */
  hero: { fontSize: 56, lineHeight: 62, fontWeight: '300', letterSpacing: -1.5, fontVariant: numeric },
  largeTitle: { fontSize: 31, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 23, lineHeight: 29, fontWeight: '700', letterSpacing: -0.3 },
  number: { fontSize: 28, lineHeight: 34, fontWeight: '400', letterSpacing: -0.6, fontVariant: numeric },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  subhead: { fontSize: 14, lineHeight: 19, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.7, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;
export type TypographyVariant = keyof typeof typography;

/** A soft, violet-tinted shadow that lifts cards off the page (light theme only). */
export const softShadow = (dark: boolean): ViewStyle => (dark ? {} : { boxShadow: '0px 6px 20px rgba(84, 70, 170, 0.08)' });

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
