import Slider from '@react-native-community/slider';
import { StyleSheet, View } from 'react-native';
import { RADIUS_LIMITS_M } from '../../config/constants';
import { roundRadius } from '../../domain/alarm/smartRadius';
import { formatDistance, type UnitSystem } from '../../domain/geo/format';
import { haptics } from '../haptics';
import { spacing, useTheme } from '../theme';
import { Text } from './Text';

/**
 * Logarithmic slider: 100 m … 20 km spans two orders of magnitude, so a linear
 * slider would make every short radius impossible to pick precisely.
 */
const RATIO = RADIUS_LIMITS_M.max / RADIUS_LIMITS_M.min;
const toPosition = (m: number) => Math.log(m / RADIUS_LIMITS_M.min) / Math.log(RATIO);
const toMeters = (t: number) => roundRadius(RADIUS_LIMITS_M.min * RATIO ** t);

export function RadiusSlider({ value, onChange, units }: { value: number; onChange: (m: number) => void; units: UnitSystem }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <Slider
        accessibilityLabel="Alarm radius"
        accessibilityValue={{ text: formatDistance(value, units) }}
        minimumValue={0}
        maximumValue={1}
        value={toPosition(value)}
        onValueChange={(t) => {
          const m = toMeters(t);
          if (m !== value) onChange(m);
        }}
        onSlidingComplete={() => haptics.tap()}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.primary}
      />
      <View style={styles.scale}>
        <Text variant="caption" color="textMuted">
          {formatDistance(RADIUS_LIMITS_M.min, units)}
        </Text>
        <Text variant="caption" color="textMuted">
          {formatDistance(RADIUS_LIMITS_M.max, units)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  scale: { flexDirection: 'row', justifyContent: 'space-between' },
});
