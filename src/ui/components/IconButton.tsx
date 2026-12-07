import { StyleSheet } from 'react-native';
import { type ColorName, radii, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Tappable } from './Pressable';

export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  background = 'surface',
  size = 40,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: ColorName;
  /** null = no background (a bare glyph with a generous touch target). */
  background?: ColorName | null;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={[styles.base, { width: size, height: size, backgroundColor: background ? colors[background] : 'transparent' }]}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} color={color} />
    </Tappable>
  );
}

const styles = StyleSheet.create({ base: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' } });
