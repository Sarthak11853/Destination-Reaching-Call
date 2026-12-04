import { Pressable, StyleSheet } from 'react-native';
import { haptics } from '../haptics';
import { type ColorName, radii, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';

export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  background = 'surfaceAlt',
  size = 40,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: ColorName;
  background?: ColorName;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.base, { width: size, height: size, backgroundColor: colors[background], opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={size * 0.5} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ base: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' } });
