import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { recommendRadius } from '../../domain/alarm/smartRadius';
import { TRAVEL_MODE_ORDER, TRAVEL_MODES } from '../../domain/alarm/travelModes';
import { formatDistance } from '../../domain/geo/format';
import { distanceM, isValidLatLng } from '../../domain/geo/geo';
import type { TravelMode } from '../../domain/alarm/types';
import { engine } from '../../engine';
import { alarmsPersistence, placesActions, placesPersistence, type SavedPlace } from '../../state/stores';
import { usePreferences } from '../../state/hooks';
import { Banner, Button, Chips, IconButton, Screen, Section, SwitchRow, Text } from '../../ui/components';
import { RadiusSlider } from '../../ui/components/RadiusSlider';
import { haptics } from '../../ui/haptics';
import { DestinationMap } from '../../ui/map/DestinationMap';
import { radii, spacing, typography, useTheme } from '../../ui/theme';
import { TRAVEL_MODE_ICONS } from '../shared/presentation';
import { startAlarm } from '../shared/startAlarm';
import { useCurrentLocation } from '../shared/useCurrentLocation';
import { AlarmOptions } from './AlarmOptions';
import { DestinationSearch } from './DestinationSearch';
import { initialDraft, useAlarmDraft } from './useAlarmDraft';

/** Route params: edit an alarm, start from a saved place, or prefill a place (e.g. from History). */
type CreateParams = { alarmId?: string; placeId?: string; name?: string; lat?: string; lng?: string; radius?: string; mode?: string };

function placeFromParams(p: CreateParams): (Omit<SavedPlace, 'id'> & { id?: string }) | undefined {
  if (p.placeId) return placesPersistence.store.getState().places.find((x) => x.id === p.placeId);
  const latitude = Number(p.lat);
  const longitude = Number(p.lng);
  if (!p.name || !isValidLatLng({ latitude, longitude })) return undefined;
  const mode = p.mode && p.mode in TRAVEL_MODES ? (p.mode as TravelMode) : undefined;
  const radius = Number(p.radius);
  return { name: p.name, coordinate: { latitude, longitude }, radiusM: Number.isFinite(radius) ? radius : undefined, travelMode: mode, createdAt: 0, lastUsedAt: null, useCount: 0 };
}

/**
 * Create or edit an alarm. Designed for the 10-second path:
 * search → tap result → (optional radius tweak) → Start.
 */
export function CreateAlarmScreen() {
  const params = useLocalSearchParams<CreateParams>();
  const prefs = usePreferences();
  const { colors } = useTheme();
  const { fix } = useCurrentLocation({ live: true });

  const editing = params.alarmId ? alarmsPersistence.store.getState().alarms.find((a) => a.id === params.alarmId) : undefined;
  const { state, dispatch, draft } = useAlarmDraft(() => initialDraft(prefs, { alarm: editing, place: placeFromParams(params) }));
  const [pickMode, setPickMode] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);

  const { place, settings } = state;
  const units = prefs.units;
  const distance = place && fix ? distanceM(fix, place.coordinate) : null;
  const smart = recommendRadius({ mode: settings.travelMode, warningMinutes: prefs.warningMinutes, accuracyM: fix?.accuracyM, observedSpeedMps: fix?.speedMps });
  const refit = () => setFitKey((k) => k + 1);

  const submit = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      if (editing) {
        await engine.editAlarm(editing.id, draft);
        haptics.confirm();
        router.back();
        return;
      }
      if (state.saveAsFavourite && !state.savedPlaceId) {
        const saved = placesActions.save({ ...draft.place, radiusM: settings.radiusM, travelMode: settings.travelMode });
        draft.savedPlaceId = saved.id;
      }
      await startAlarm(draft, { currentFix: fix, replaceCurrentScreen: true });
    } finally {
      setBusy(false);
    }
  };

  if (!place) {
    return (
      <Screen edges={[]}>
        <DestinationSearch
          near={fix}
          onSelect={(s, saved) => {
            dispatch({ type: 'place', place: { name: s.name, address: s.address, coordinate: s.coordinate }, savedPlaceId: saved?.id, radiusM: saved?.radiusM, travelMode: saved?.travelMode });
            refit();
          }}
          onPickOnMap={() => {
            dispatch({ type: 'place', place: { name: 'Dropped pin', coordinate: fix ?? { latitude: 51.5072, longitude: -0.1276 } } });
            setPickMode(true);
            refit();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          label={editing ? 'Save changes' : 'Start alarm'}
          icon={editing ? 'checkmark' : 'alarm'}
          size="lg"
          loading={busy}
          disabled={!place.name.trim()}
          onPress={() => void submit()}
        />
      }
    >
      <Stack.Screen options={{ title: editing ? 'Edit alarm' : 'New alarm' }} />
      <View>
        <DestinationMap
          destination={place.coordinate}
          radiusM={settings.radiusM}
          earlyRadiusM={settings.earlyWarning.enabled ? settings.radiusM + settings.earlyWarning.leadM : null}
          mode={pickMode ? 'pick' : 'view'}
          onPick={(coordinate) => dispatch({ type: 'move', coordinate })}
          fitKey={fitKey}
          height={260}
        />
        <View style={styles.mapActions}>
          <Button
            label={pickMode ? 'Done' : 'Adjust pin'}
            icon={pickMode ? 'checkmark' : 'move'}
            variant={pickMode ? 'primary' : 'secondary'}
            onPress={() => {
              setPickMode((p) => !p);
              if (pickMode) refit();
            }}
          />
        </View>
      </View>
      {pickMode && (
        <Text variant="caption" color="textMuted">
          Drag the map to place the pin, or long-press anywhere.
        </Text>
      )}

      <View style={styles.placeRow}>
        <View style={styles.flex}>
          <TextInput
            value={place.name}
            onChangeText={(name) => dispatch({ type: 'rename', name })}
            style={[typography.heading, { color: colors.text }]}
            accessibilityLabel="Destination name"
            placeholder="Destination name"
            placeholderTextColor={colors.textMuted}
          />
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {[place.address, distance != null ? `${formatDistance(distance, units)} from you (straight line)` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {!editing && <IconButton icon="search" label="Change destination" onPress={() => dispatch({ type: 'place', place: null })} />}
      </View>

      <Section title="Travelling by">
        <Chips
          scrollable
          options={TRAVEL_MODE_ORDER.map((m) => ({ value: m, label: TRAVEL_MODES[m].label, icon: TRAVEL_MODE_ICONS[m] }))}
          selected={settings.travelMode}
          onChange={(mode) => dispatch({ type: 'mode', mode })}
        />
      </Section>

      <Section
        title="Ring when within"
        action={
          smart.radiusM !== settings.radiusM ? (
            <Button
              variant="ghost"
              icon="sparkles-outline"
              label={`Smart: ${formatDistance(smart.radiusM, units)}`}
              accessibilityHint={`About ${prefs.warningMinutes} minutes of warning at ${TRAVEL_MODES[settings.travelMode].label.toLowerCase()} speed`}
              onPress={() => {
                dispatch({ type: 'radius', radiusM: smart.radiusM });
                refit();
              }}
            />
          ) : (
            <Text variant="caption" color="success">
              Smart radius
            </Text>
          )
        }
      >
        <View style={[styles.radiusValue, { backgroundColor: colors.surface }]}>
          <Text variant="title">{formatDistance(settings.radiusM, units)}</Text>
          <Text variant="caption" color="textMuted">
            ≈ {Math.max(1, Math.round(settings.radiusM / TRAVEL_MODES[settings.travelMode].typicalSpeedMps / 60))} min warning by {TRAVEL_MODES[settings.travelMode].label.toLowerCase()}
          </Text>
        </View>
        <RadiusSlider value={settings.radiusM} onChange={(radiusM) => dispatch({ type: 'radius', radiusM })} units={units} />
      </Section>

      {distance != null && distance <= settings.radiusM && (
        <Banner tone="warning" title="You're already inside this radius" body="The alarm would ring immediately. Choose a smaller radius." />
      )}
      {fix?.accuracyM != null && fix.accuracyM > settings.radiusM / 2 && (
        <Banner
          tone="info"
          title="Location is approximate right now"
          body={`Current accuracy is about ${formatDistance(fix.accuracyM, units)}. A larger radius is more reliable.`}
        />
      )}

      {!editing && !state.savedPlaceId && (
        <SwitchRow icon="star-outline" title="Save to places" subtitle="For one-tap quick alarms later." value={state.saveAsFavourite} onChange={(on) => dispatch({ type: 'favourite', on })} />
      )}

      <Button
        label={showOptions ? 'Hide alarm options' : 'Alarm options'}
        icon={showOptions ? 'chevron-up' : 'options-outline'}
        variant="ghost"
        onPress={() => setShowOptions((s) => !s)}
      />
      {showOptions && <AlarmOptions state={state} dispatch={dispatch} units={units} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mapActions: { position: 'absolute', top: spacing.md, left: spacing.md },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  radiusValue: { borderRadius: radii.md, padding: spacing.md, alignItems: 'center' },
});
