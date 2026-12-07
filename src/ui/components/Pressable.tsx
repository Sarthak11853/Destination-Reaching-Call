import type { ReactNode } from 'react';
import { Pressable as RNPressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { haptics } from '../haptics';

/**
 * The one press behaviour used everywhere: a light haptic and a subtle press state
 * (dim + tiny scale), so every tappable thing feels the same.
 */
export function Tappable({
  children,
  onPress,
  style,
  pressedStyle,
  haptic = true,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  haptic?: boolean;
}) {
  return (
    <RNPressable
      {...rest}
      onPress={
        onPress
          ? (e) => {
              if (haptic) haptics.tap();
              onPress(e);
            }
          : undefined
      }
      style={({ pressed }) => [style, pressed && (pressedStyle ?? DEFAULT_PRESSED)]}
    >
      {children}
    </RNPressable>
  );
}

const DEFAULT_PRESSED: ViewStyle = { opacity: 0.7, transform: [{ scale: 0.985 }] };
