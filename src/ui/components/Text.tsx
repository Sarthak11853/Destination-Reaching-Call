import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { type ColorName, typography, type TypographyVariant, useTheme } from '../theme';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
}

const LARGE: ReadonlySet<TypographyVariant> = new Set(['hero', 'largeTitle', 'title', 'number']);

export function Text({ variant = 'body', color = 'text', align, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      // Large text is already large: cap its scaling so layouts survive accessibility sizes.
      maxFontSizeMultiplier={LARGE.has(variant) ? 1.3 : 1.8}
      style={[typography[variant], { color: colors[color], textAlign: align }, style]}
      {...rest}
    />
  );
}
