import { OfflineManager } from '@maplibre/maplibre-react-native';
import { MAP_STYLES, type MapStyleName } from '../../config/providers';
import type { Alarm } from '../../domain/alarm/types';
import { offlineAreaFor } from '../../domain/geo/tiles';
import { approachRadiusM } from '../../domain/monitoring/rings';

/**
 * Keeps the map around each active alarm's destination available offline, so the
 * journey map still shows streets when the connection drops on the way. One small
 * MapLibre offline pack per alarm and map style; packs of finished alarms are deleted.
 * Downloads run natively and only while online.
 */

const APP_TAG = 'nearyet';

interface PackMeta {
  app: typeof APP_TAG;
  alarmId: string;
  style: MapStyleName;
  /** Changes when the destination or rings change, so the pack is replaced. */
  key: string;
}

const isOurs = (m: Record<string, unknown>): m is Record<string, unknown> & PackMeta => m.app === APP_TAG && typeof m.alarmId === 'string';

function wantedPacks(alarms: Alarm[]): Map<string, { meta: PackMeta; area: ReturnType<typeof offlineAreaFor> }> {
  const wanted = new Map<string, { meta: PackMeta; area: ReturnType<typeof offlineAreaFor> }>();
  for (const alarm of alarms) {
    const { latitude, longitude } = alarm.place.coordinate;
    const outer = approachRadiusM(alarm);
    const key = `${latitude.toFixed(5)},${longitude.toFixed(5)},${Math.round(outer)}`;
    const area = offlineAreaFor(alarm.place.coordinate, outer);
    for (const style of Object.keys(MAP_STYLES) as MapStyleName[]) {
      wanted.set(`${alarm.id}|${style}`, { meta: { app: APP_TAG, alarmId: alarm.id, style, key }, area });
    }
  }
  return wanted;
}

let running: Promise<void> | null = null;
let queued: Alarm[] | null = null;

/** Makes the stored packs match `activeAlarms`. Safe to call often; runs are serialised. */
export function syncOfflineAreas(activeAlarms: Alarm[]): Promise<void> {
  if (running) {
    queued = activeAlarms;
    return running;
  }
  running = doSync(activeAlarms)
    .catch((e) => console.warn('[offline maps] sync failed', e))
    .finally(() => {
      running = null;
      if (queued) {
        const next = queued;
        queued = null;
        void syncOfflineAreas(next);
      }
    });
  return running;
}

async function doSync(activeAlarms: Alarm[]) {
  const wanted = wantedPacks(activeAlarms);
  const packs = await OfflineManager.getPacks();
  for (const pack of packs) {
    const meta = pack.metadata;
    if (!isOurs(meta)) continue;
    const id = `${meta.alarmId}|${meta.style}`;
    const want = wanted.get(id);
    if (want && want.meta.key === meta.key) {
      wanted.delete(id); // already stored (or downloading)
      const status = await pack.status().catch(() => null);
      if (status && status.state === 'inactive' && status.percentage < 100) await pack.resume().catch(() => undefined);
    } else {
      await OfflineManager.deletePack(pack.id).catch(() => undefined);
    }
  }
  for (const { meta, area } of wanted.values()) {
    await OfflineManager.createPack(
      { mapStyle: MAP_STYLES[meta.style], bounds: area.bounds, minZoom: area.minZoom, maxZoom: area.maxZoom, metadata: { ...meta } },
      (pack, status) => {
        if (status.state === 'complete') OfflineManager.removeListener(pack.id);
      },
      (pack, error) => {
        // e.g. a style the server doesn't offer: drop it, the other style still works.
        console.warn('[offline maps] download failed', error.message);
        OfflineManager.removeListener(pack.id);
        void OfflineManager.deletePack(pack.id).catch(() => undefined);
      },
    ).catch((e) => console.warn('[offline maps] could not start download', e));
  }
}

/** Removes downloaded areas and the map cache (part of "Delete all data"). */
export async function clearOfflineMaps(): Promise<void> {
  await OfflineManager.resetDatabase().catch((e) => console.warn('[offline maps] reset failed', e));
}
