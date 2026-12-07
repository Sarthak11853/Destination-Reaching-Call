import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TravelMode } from '../../domain/alarm/types';
import { formatDistance } from '../../domain/geo/format';
import type { LatLng } from '../../domain/geo/types';
import { type LocalPlace, searchLocalPlaces } from '../../domain/places/localSearch';
import { useOnline } from '../../services/network/connectivity';
import { usePreferences } from '../../state/hooks';
import { ListGroup, ListItem, Notice, Section, Text, TextField } from '../../ui/components';
import { spacing } from '../../ui/theme';
import { useLocalPlaces } from './useLocalPlaces';
import { usePlaceSearch } from './usePlaceSearch';

export interface DestinationChoice {
  name: string;
  address?: string;
  coordinate: LatLng;
  savedPlaceId?: string;
  radiusM?: number;
  travelMode?: TravelMode;
}

export interface DestinationSearchProps {
  near: LatLng | null;
  onSelect: (choice: DestinationChoice) => void;
  onPickOnMap: () => void;
}

/**
 * Finding a destination. Places already on the phone come first and work offline;
 * online search (Photon) adds results below. Coordinates and full Maps links are
 * parsed on the device.
 */
export function DestinationSearch({ near, onSelect, onPickOnMap }: DestinationSearchProps) {
  const [query, setQuery] = useState('');
  const online = useOnline();
  const { units } = usePreferences();
  const search = usePlaceSearch(query, near, online);
  const local = useLocalPlaces();
  const localMatches = useMemo(() => searchLocalPlaces(local, query, query.trim() ? 5 : 8), [local, query]);

  const localSubtitle = (p: LocalPlace) =>
    p.address || [p.radiusM ? `Rings within ${formatDistance(p.radiusM, units)}` : null, p.source === 'saved' ? 'Saved' : 'Recent'].filter(Boolean).join(' · ');

  return (
    <View style={styles.wrap}>
      <TextField
        autoFocus
        icon="search"
        value={query}
        onChangeText={setQuery}
        onClear={() => setQuery('')}
        loading={search.status === 'loading'}
        placeholder="Station, address, coordinates or link"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search destination"
      />

      <ListGroup>
        <ListItem icon="map-outline" title="Choose on the map" onPress={onPickOnMap} chevron />
      </ListGroup>

      {!online && (
        <Notice
          icon="cloud-offline-outline"
          title="You’re offline"
          body="Search needs internet. Your places, coordinates and full Maps links still work — and so do alarms."
        />
      )}

      {localMatches.length > 0 && (
        <Section title={query.trim() ? 'Your places' : 'Saved & recent'}>
          <ListGroup>
            {localMatches.map((p) => (
              <ListItem
                key={p.key}
                icon={p.source === 'saved' ? 'star-outline' : 'time-outline'}
                title={p.name}
                subtitle={localSubtitle(p)}
                onPress={() => onSelect(p)}
              />
            ))}
          </ListGroup>
        </Section>
      )}

      {search.status === 'results' && (
        <Section title={search.source === 'parsed' ? 'From what you entered' : 'Search results'} footer={search.source === 'search' ? 'Search by Photon · © OpenStreetMap contributors' : undefined}>
          {search.results.length === 0 ? (
            <Text variant="subhead" color="textMuted" style={styles.hint}>
              No places found. Try another spelling, or choose on the map.
            </Text>
          ) : (
            <ListGroup>
              {search.results.map((r) => (
                <ListItem key={r.id} icon="location-outline" title={r.name} subtitle={r.address} onPress={() => onSelect(r)} />
              ))}
            </ListGroup>
          )}
        </Section>
      )}
      {search.status === 'error' && <Notice tone="warning" title="Search unavailable" body={search.message} />}
      {search.status === 'offline' && localMatches.length === 0 && (
        <Text variant="subhead" color="textMuted" style={styles.hint}>
          Nothing on this phone matches “{query.trim()}”. Choose on the map, or paste coordinates.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl },
  hint: { paddingHorizontal: spacing.xs },
});
