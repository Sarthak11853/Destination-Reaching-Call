import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';
import type { LatLng } from '../../domain/geo/types';
import type { PlaceSuggestion } from '../../services/geocoding/types';
import { useSavedPlaces } from '../../state/hooks';
import type { SavedPlace } from '../../state/stores';
import { Banner, Button, Icon, IconButton, ListRow, Section, Text } from '../../ui/components';
import { radii, spacing, typography, useTheme } from '../../ui/theme';
import { usePlaceSearch } from './usePlaceSearch';

export interface DestinationSearchProps {
  near: LatLng | null;
  onSelect: (place: PlaceSuggestion, saved?: SavedPlace) => void;
  onPickOnMap: () => void;
}

export function DestinationSearch({ near, onSelect, onPickOnMap }: DestinationSearchProps) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const search = usePlaceSearch(query, near);
  const saved = useSavedPlaces();
  const q = query.trim().toLowerCase();
  const savedMatches = useMemo(() => (q ? saved.filter((p) => p.name.toLowerCase().includes(q)) : saved).slice(0, 5), [saved, q]);

  return (
    <View style={styles.wrap}>
      <View style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Icon name="search" size={20} color="textMuted" />
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="Station, address, coordinates or Maps link"
          placeholderTextColor={colors.textMuted}
          style={[typography.body, styles.field, { color: colors.text }]}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search destination"
          clearButtonMode="never"
        />
        {search.status === 'loading' && <ActivityIndicator color={colors.primary} />}
        {query.length > 0 && <IconButton icon="close" label="Clear search" size={28} onPress={() => setQuery('')} />}
      </View>

      <Button label="Choose on map instead" icon="map-outline" variant="secondary" onPress={onPickOnMap} />

      {savedMatches.length > 0 && (
        <Section title="Saved places">
          {savedMatches.map((p) => (
            <ListRow key={p.id} icon="star" iconColor="warning" title={p.name} subtitle={p.address} onPress={() => onSelect({ ...p, address: p.address ?? "" }, p)} />
          ))}
        </Section>
      )}

      {search.status === 'results' && (
        <Section title={search.source === 'parsed' ? 'From your input' : 'Results'}>
          {search.results.length === 0 ? (
            <Text color="textMuted">No places found. Try a different spelling, or choose on the map.</Text>
          ) : (
            search.results.map((r) => <ListRow key={r.id} icon="location-outline" title={r.name} subtitle={r.address} onPress={() => onSelect(r)} />)
          )}
          {search.source === 'search' && (
            <Text variant="caption" color="textMuted">
              Search by Photon · © OpenStreetMap contributors
            </Text>
          )}
        </Section>
      )}
      {search.status === 'error' && <Banner tone="warning" title="Search unavailable" body={search.message} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  input: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, borderWidth: 1, paddingHorizontal: spacing.md, minHeight: 52 },
  field: { flex: 1, paddingVertical: spacing.sm },
});
