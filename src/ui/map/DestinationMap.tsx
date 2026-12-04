import { Camera, type CameraRef, GeoJSONSource, Layer, Map, Marker, NativeUserLocation } from '@maplibre/maplibre-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MAP_STYLES } from '../../config/providers';
import { circlePolygon, destinationPoint } from '../../domain/geo/geo';
import type { LatLng } from '../../domain/geo/types';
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
}

const DEFAULT_CENTER: LatLng = { latitude: 20, longitude: 0 };

function boundsFor(points: LatLng[]): [number, number, number, number] {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

/**
 * MapLibre map with the alarm radius drawn as GeoJSON. Map tiles need a connection;
 * when they can't load, an overlay says so — the alarm itself never depends on the map.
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
}: DestinationMapProps) {
  const { dark, colors } = useTheme();
  const camera = useRef<CameraRef>(null);
  const [styleUrl, setStyleUrl] = useState<string>(dark ? MAP_STYLES.dark : MAP_STYLES.light);
  const [failed, setFailed] = useState(false);

  useEffect(() => setStyleUrl(dark ? MAP_STYLES.dark : MAP_STYLES.light), [dark]);

  const radius = useMemo(() => (destination ? circlePolygon(destination, radiusM) : null), [destination, radiusM]);
  const early = useMemo(
    () => (destination && earlyRadiusM && earlyRadiusM > radiusM ? circlePolygon(destination, earlyRadiusM) : null),
    [destination, earlyRadiusM, radiusM],
  );

  useEffect(() => {
    if (!destination) return;
    const outer = Math.max(radiusM, earlyRadiusM ?? 0) * 1.15;
    const points = [0, 90, 180, 270].map((b) => destinationPoint(destination, b, outer));
    if (user) points.push(user);
    camera.current?.fitBounds(boundsFor(points), { padding: { top: 48, bottom: 48, left: 32, right: 32 }, duration: 600 });
    // Fit only when the caller asks (fitKey), not on every pan in pick mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const center = destination ?? user ?? DEFAULT_CENTER;

  return (
    <View style={[styles.wrap, height ? { height } : styles.flex, { backgroundColor: colors.surfaceAlt }]}>
      <Map
        style={styles.flex}
        mapStyle={styleUrl}
        logo={false}
        // The style's own OpenStreetMap / OpenFreeMap attribution (required by their terms).
        attribution
        attributionPosition={{ bottom: 8, right: 8 }}
        compass={false}
        touchPitch={false}
        onDidFailLoadingMap={() => {
          if (styleUrl !== MAP_STYLES.light) setStyleUrl(MAP_STYLES.light);
          else setFailed(true);
        }}
        onDidFinishLoadingStyle={() => setFailed(false)}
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
            <Layer id="early-line" type="line" paint={{ 'line-color': colors.mapEarly, 'line-width': 2, 'line-dasharray': [2, 2] }} />
          </GeoJSONSource>
        )}
        {radius && (
          <GeoJSONSource id="radius" data={radius}>
            <Layer id="radius-fill" type="fill" paint={{ 'fill-color': colors.mapRadius, 'fill-opacity': 0.14 }} />
            <Layer id="radius-line" type="line" paint={{ 'line-color': colors.mapRadius, 'line-width': 2 }} />
          </GeoJSONSource>
        )}
        {destination && mode === 'view' && (
          <Marker lngLat={[destination.longitude, destination.latitude]} anchor="bottom">
            <View accessibilityLabel="Destination">
              <Icon name="location" size={36} color="danger" />
            </View>
          </Marker>
        )}
      </Map>
      {mode === 'pick' && (
        <View pointerEvents="none" style={styles.centerPin}>
          <Icon name="location" size={40} color="danger" />
        </View>
      )}
      {failed && (
        <View style={[styles.offline, { backgroundColor: colors.surface }]}>
          <Icon name="cloud-offline-outline" size={18} color="textMuted" />
          <Text variant="caption" color="textMuted" style={styles.flex}>
            Map unavailable offline. Your alarm still works without it.
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { overflow: 'hidden', borderRadius: radii.lg },
  centerPin: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 },
  offline: { position: 'absolute', left: spacing.md, right: spacing.md, top: spacing.md, flexDirection: 'row', gap: spacing.sm, padding: spacing.sm, borderRadius: radii.md, alignItems: 'center' },
});
