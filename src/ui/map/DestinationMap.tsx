import { Camera, type CameraRef, GeoJSONSource, Layer, Map, Marker, NativeUserLocation, type StyleSpecification } from '@maplibre/maplibre-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MAP_STYLES } from '../../config/providers';
import { circlePolygon, destinationPoint } from '../../domain/geo/geo';
import type { LatLng } from '../../domain/geo/types';
import { useOnline } from '../../services/network/connectivity';
import { Icon } from '../components/Icon';
import { Text } from '../components/Text';
import { radii, spacing, useTheme } from '../theme';

export interface DestinationMapProps {
  destination: LatLng | null;
  radiusM: number;
  earlyRadiusM?: number | null;
  /** Also keep the user in view (Active Journey). */
  user?: LatLng | null;
  showUserDot?: boolean;
  /** 'pick': a fixed centre pin; panning the map moves the destination. */
  mode?: 'view' | 'pick';
  onPick?: (p: LatLng) => void;
  /** Changing this re-fits the camera to the destination, radius (and user). */
  fitKey?: string | number;
  height?: number;
  rounded?: boolean;
}

const DEFAULT_CENTER: LatLng = { latitude: 20, longitude: 0 };

/**
 * Last resort when no map style can load (offline, nothing cached): a plain canvas.
 * The rings, the destination and your position still draw on it, so the map keeps
 * answering "how far, which way" without any network.
 */
const blankStyle = (background: string): StyleSpecification => ({
  version: 8,
  name: 'offline',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': background } }],
});

function boundsFor(points: LatLng[]): [number, number, number, number] {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

/**
 * MapLibre map with the alarm radius drawn as GeoJSON. Styles are tried in order —
 * preferred (light/dark), light, blank — so the map degrades instead of failing.
 * Areas around active alarms are kept offline by services/maps/offlineAreas.
 */
export const DestinationMap = memo(function DestinationMap({
  destination,
  radiusM,
  earlyRadiusM,
  user,
  showUserDot = true,
  mode = 'view',
  onPick,
  fitKey,
  height,
  rounded = true,
}: DestinationMapProps) {
  const { dark, colors } = useTheme();
  const online = useOnline();
  const camera = useRef<CameraRef>(null);
  const chain = useMemo(() => (dark ? [MAP_STYLES.dark, MAP_STYLES.light] : [MAP_STYLES.light]), [dark]);
  const [attempt, setAttempt] = useState(0);
  // A new theme or a returning connection deserves a fresh try at the real map.
  const [retryKey, setRetryKey] = useState(`${dark}|${online}`);
  if (retryKey !== `${dark}|${online}`) {
    setRetryKey(`${dark}|${online}`);
    setAttempt(0);
  }
  const blank = attempt >= chain.length;
  const mapStyle = blank ? blankStyle(colors.surface) : chain[attempt]!;

  const radius = useMemo(() => (destination ? circlePolygon(destination, radiusM) : null), [destination, radiusM]);
  const early = useMemo(
    () => (destination && earlyRadiusM && earlyRadiusM > radiusM ? circlePolygon(destination, earlyRadiusM) : null),
    [destination, earlyRadiusM, radiusM],
  );

  useEffect(() => {
    if (!destination) return;
    const outer = Math.max(radiusM, earlyRadiusM ?? 0) * 1.2;
    const points = [0, 90, 180, 270].map((b) => destinationPoint(destination, b, outer));
    if (user) points.push(user);
    camera.current?.fitBounds(boundsFor(points), { padding: { top: 56, bottom: 40, left: 32, right: 32 }, duration: 600 });
    // Fit only when the caller asks (fitKey), not on every pan in pick mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const center = destination ?? user ?? DEFAULT_CENTER;

  return (
    <View style={[styles.wrap, height ? { height } : styles.flex, rounded && styles.rounded, { backgroundColor: colors.surface }]}>
      <Map
        style={styles.flex}
        mapStyle={mapStyle}
        logo={false}
        // The style's own OpenStreetMap / OpenFreeMap attribution (required by their terms).
        attribution={!blank}
        attributionPosition={{ bottom: 8, right: 8 }}
        compass={false}
        touchPitch={false}
        touchRotate={false}
        onDidFailLoadingMap={() => setAttempt((a) => a + 1)}
        onLongPress={(e) => {
          const [longitude, latitude] = e.nativeEvent.lngLat;
          onPick?.({ latitude, longitude });
        }}
        onRegionDidChange={(e) => {
          if (mode !== 'pick' || !e.nativeEvent.userInteraction) return;
          const [longitude, latitude] = e.nativeEvent.center;
          onPick?.({ latitude, longitude });
        }}
      >
        <Camera ref={camera} initialViewState={{ center: [center.longitude, center.latitude], zoom: destination ? 13 : 2 }} />
        {showUserDot && <NativeUserLocation />}
        {early && (
          <GeoJSONSource id="early" data={early}>
            <Layer id="early-line" type="line" paint={{ 'line-color': colors.mapEarly, 'line-width': 1.5, 'line-dasharray': [2, 2] }} />
          </GeoJSONSource>
        )}
        {radius && (
          <GeoJSONSource id="radius" data={radius}>
            <Layer id="radius-fill" type="fill" paint={{ 'fill-color': colors.accent, 'fill-opacity': 0.12 }} />
            <Layer id="radius-line" type="line" paint={{ 'line-color': colors.accent, 'line-width': 1.5 }} />
          </GeoJSONSource>
        )}
        {destination && mode === 'view' && (
          <Marker lngLat={[destination.longitude, destination.latitude]} anchor="center">
            <Pin />
          </Marker>
        )}
      </Map>
      {mode === 'pick' && (
        <View pointerEvents="none" style={styles.centerPin}>
          <Pin lifted />
        </View>
      )}
      {blank && (
        <View style={[styles.offline, { backgroundColor: colors.elevated }]} accessibilityRole="text">
          <Icon name="cloud-offline-outline" size={14} color="textMuted" />
          <Text variant="caption" color="textMuted">
            Offline · streets unavailable, alarm unaffected
          </Text>
        </View>
      )}
    </View>
  );
});

/** Destination marker: a calm dot in the accent colour with a white ring. */
function Pin({ lifted }: { lifted?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Destination" style={lifted && styles.lifted}>
      <View style={[styles.pin, { backgroundColor: colors.accent }]} />
      {lifted && <View style={[styles.stem, { backgroundColor: colors.accent }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { overflow: 'hidden' },
  rounded: { borderRadius: radii.lg },
  centerPin: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  lifted: { alignItems: 'center', marginBottom: 34 },
  pin: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  stem: { width: 2, height: 12, borderRadius: 1 },
  offline: {
    position: 'absolute',
    left: spacing.md,
    top: spacing.md,
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    alignItems: 'center',
  },
});
