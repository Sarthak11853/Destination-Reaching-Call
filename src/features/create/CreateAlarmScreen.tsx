import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { SOUNDS } from '../../config/alertCatalog';
import { recommendRadius } from '../../domain/alarm/smartRadius';
import { TRAVEL_MODE_ORDER, TRAVEL_MODES } from '../../domain/alarm/travelModes';
import type { TravelMode } from '../../domain/alarm/types';
import { formatDistance, formatDuration } from '../../domain/geo/format';
import { distanceM, isValidLatLng } from '../../domain/geo/geo';
import { engine } from '../../engine';
import { usePreferences } from '../../state/hooks';
import { alarmsPersistence, placesActions, placesPersistence, type SavedPlace } from '../../state/stores';
import { Button, Chips, Icon, IconButton, ListGroup, ListItem, Notice, RadiusSlider, Screen, Section, StatusDot, SwitchItem, Tappable, Text } from '../../ui/components';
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
  const mode = TRAVEL_MODES[settings.travelMode];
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
          onSelect={(c) => {
            dispatch({ type: 'place', place: { name: c.name, address: c.address || undefined, coordinate: c.coordinate }, savedPlaceId: c.savedPlaceId, radiusM: c.radiusM, travelMode: c.travelMode });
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

  const optionsSummary = [settings.earlyWarning.enabled ? 'Early warning' : null, settings.sleepMode ? 'Sleep mode' : null, SOUNDS[settings.sound].label, settings.recurrence ? 'Repeats' : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen
      edges={['bottom']}
      footer={<Button label={editing ? 'Save changes' : 'Start alarm'} size="lg" loading={busy} disabled={!place.name.trim()} onPress={() => void submit()} />}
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
          height={250}
        />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={pickMode ? 'Done adjusting the pin' : 'Adjust the pin'}
          onPress={() => {
            setPickMode((p) => !p);
            if (pickMode) refit();
          }}
          style={[styles.mapPill, { backgroundColor: pickMode ? colors.primary : colors.elevated }]}
        >
          <Icon name={pickMode ? 'checkmark' : 'move-outline'} size={16} color={pickMode ? 'onPrimary' : 'text'} />
          <Text variant="callout" color={pickMode ? 'onPrimary' : 'text'}>
            {pickMode ? 'Done' : 'Adjust pin'}
          </Text>
        </Tappable>
        {pickMode && (
          <Text variant="caption" color="textMuted" align="center" style={styles.pickHint}>
            Drag the map to move the pin, or long-press a spot
          </Text>
        )}
      </View>

      <View style={styles.placeRow}>
        <View style={styles.flex}>
          <TextInput
            value={place.name}
            onChangeText={(name) => dispatch({ type: 'rename', name })}
            style={[typography.title, styles.nameInput, { color: colors.text }]}
            selectionColor={colors.accent}
            accessibilityLabel="Destination name"
            placeholder="Name this place"
            placeholderTextColor={colors.textFaint}
          />
          <Text variant="subhead" color="textMuted" numberOfLines={2}>
            {[place.address, distance != null ? `${formatDistance(distance, units)} away` : null].filter(Boolean).join(' · ') || 'Straight-line distance appears once your location is known'}
          </Text>
        </View>
        {!editing && <IconButton icon="search" label="Change destination" onPress={() => dispatch({ type: 'place', place: null })} />}
      </View>

      <Section title="Travelling by">
        <Chips
          scrollable
          options={TRAVEL_MODE_ORDER.map((m) => ({ value: m, label: TRAVEL_MODES[m].label, icon: TRAVEL_MODE_ICONS[m] }))}
          selected={settings.travelMode}
          onChange={(travelMode) => dispatch({ type: 'mode', mode: travelMode })}
        />
      </Section>

      <Section title="Ring within">
        <View style={[styles.radius, { backgroundColor: colors.surface }]}>
          <Text variant="hero" align="center" accessibilityLiveRegion="polite">
            {formatDistance(settings.radiusM, units)}
          </Text>
          <Text variant="subhead" color="textMuted" align="center">
            about {formatDuration(settings.radiusM / mode.typicalSpeedMps)} before arrival by {mode.label.toLowerCase()}
          </Text>
          <View style={styles.slider}>
            <RadiusSlider value={settings.radiusM} onChange={(radiusM) => dispatch({ type: 'radius', radiusM })} units={units} />
          </View>
          <View style={styles.smart}>
            {smart.radiusM !== settings.radiusM ? (
              <Tappable
                accessibilityRole="button"
                accessibilityLabel={`Use smart radius, ${formatDistance(smart.radiusM, units)}`}
                accessibilityHint={`About ${prefs.warningMinutes} minutes of warning at ${mode.label.toLowerCase()} speed`}
                onPress={() => {
                  dispatch({ type: 'radius', radiusM: smart.radiusM });
                  refit();
                }}
                style={styles.smartLink}
              >
                <Icon name="sparkles-outline" size={15} color="accent" />
                <Text variant="callout" color="accent">
                  Smart radius · {formatDistance(smart.radiusM, units)}
                </Text>
              </Tappable>
            ) : (
              <StatusDot tone="accent" label="Smart radius for this trip" />
            )}
          </View>
        </View>
      </Section>

      {distance != null && distance <= settings.radiusM && (
        <Notice tone="warning" title="You’re already inside this radius" body="The alarm would ring straight away. Choose a smaller radius." />
      )}
      {fix?.accuracyM != null && fix.accuracyM > settings.radiusM / 2 && (
        <Notice title="Your location is approximate right now" body={`Accuracy is about ${formatDistance(fix.accuracyM, units)}. A larger radius is more reliable.`} />
      )}

      <ListGroup>
        {!editing && !state.savedPlaceId && (
          <SwitchItem icon="star-outline" title="Save to places" subtitle="Start it with one tap next time" value={state.saveAsFavourite} onChange={(on) => dispatch({ type: 'favourite', on })} />
        )}
        <ListItem
          icon="options-outline"
          title="Alarm options"
          subtitle={optionsSummary}
          onPress={() => setShowOptions((s) => !s)}
          right={<Icon name={showOptions ? 'chevron-up' : 'chevron-down'} size={16} color="textFaint" />}
        />
      </ListGroup>
      {showOptions && <AlarmOptions state={state} dispatch={dispatch} units={units} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: spacing.xs },
  mapPill: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md + 2,
    minHeight: 36,
    borderRadius: radii.pill,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  pickHint: { marginTop: spacing.sm },
  placeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  nameInput: { padding: 0 },
  radius: { borderRadius: radii.lg, paddingTop: spacing.xl, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg, gap: spacing.xs },
  slider: { marginTop: spacing.md },
  smart: { alignItems: 'center', marginTop: spacing.sm, minHeight: 28, justifyContent: 'center' },
  smartLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, paddingVertical: spacing.xs },
});

