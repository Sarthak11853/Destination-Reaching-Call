import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '../state/hooks';

const palette = {
  light: {
    background: '#F5F7FB',
    surface: '#FFFFFF',
    surfaceAlt: '#EDF1F8',
    text: '#0B1220',
    textMuted: '#5B6476',
    border: '#E1E6EF',
    primary: '#2F6BFF',
    primaryMuted: '#E3ECFF',
    onPrimary: '#FFFFFF',
    success: '#13945F',
    successMuted: '#DDF5EA',
    warning: '#B7791F',
    warningMuted: '#FDF1DC',
    danger: '#D93D42',
    dangerMuted: '#FDE4E4',
    mapRadius: '#2F6BFF',
    mapEarly: '#B7791F',
    overlay: 'rgba(11,18,32,0.45)',
  },
  dark: {
    background: '#0A0F1C',
    surface: '#131B2D',
    surfaceAlt: '#1B2540',
    text: '#F2F5FA',
    textMuted: '#97A1B6',
    border: '#24304A',
    primary: '#5B8CFF',
    primaryMuted: '#1C2B52',
    onPrimary: '#FFFFFF',
    success: '#34C38A',
    successMuted: '#123326',
    warning: '#F0B54A',
    warningMuted: '#3A2C10',
    danger: '#FF6B6F',
    dangerMuted: '#3D1517',
    mapRadius: '#5B8CFF',
    mapEarly: '#F0B54A',
    overlay: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ColorName = keyof (typeof palette)['light'];
export type Colors = Record<ColorName, string>;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radii = { sm: 8, md: 12, lg: 18, xl: 26, pill: 999 } as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;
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
