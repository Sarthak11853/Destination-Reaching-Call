# NearYet — Architecture

NearYet wakes you up before your stop. This document records *why* the app is built the
way it is. Reliability and battery life outrank everything else, so most decisions below
trade feature breadth for fewer moving parts.

## 1. Requirements that shape the design

| Requirement | Consequence |
| --- | --- |
| Must ring with the screen locked, app backgrounded or killed | Monitoring is owned by the **OS**, not by a JS loop. |
| Minimal battery | No GPS while far away. GPS only near the destination, and only as precise as needed. |
| Works offline once configured | Geofences, GPS, alarm logic, sounds and storage are all on-device. Offline, a GPS backup tier replaces network-assisted geofencing (§2 *Offline*), search falls back to saved and recent places, and the map around each active alarm is kept offline (§8). |
| No account, no server | All data is local (AsyncStorage), no analytics, no location upload. |
| Honest about OS limits | A readiness check and in-app copy say exactly what can and cannot be guaranteed. |

## 2. Hybrid monitoring: three rings per alarm

```
           ┌───────────────── approach ring (geofence) ─────────────────┐
           │   r + early lead + travel-mode margin (≈ 4 min of travel)  │
           │        ┌──────── early-warning ring (optional) ───────┐    │
           │        │          ┌──── arrival ring ─────┐           │    │
           │        │          │   alarm radius r  ★   │           │    │
           │        │          └───────────────────────┘           │    │
           │        └──────────────────────────────────────────────┘    │
           └────────────────────────────────────────────────────────────┘
```

* **Far away (dormant tier)** — only OS geofences are registered
  (Android `GeofencingClient`, iOS `CLLocationManager` region monitoring, via
  `expo-location` + `expo-task-manager`). The OS uses cell/Wi-Fi/significant-change
  signals; NearYet's code does not run at all. Cost ≈ zero.
* **Approach tier** — entering the approach ring wakes the app, which starts
  background location updates at *Balanced* accuracy (Wi-Fi/cell, ~100 m) with a large
  distance filter. On Android this shows a foreground-service notification
  ("Watching your approach to …"), which the OS requires and which is honest.
* **Final tier** — when within ~1 minute of travel of the outermost trigger ring the
  updates switch to *High* accuracy GPS with a small distance filter.
* Leaving the approach ring by a hysteresis margin stops location updates
  immediately; the geofence will wake us again.

### Android: one service for the whole journey

Android (12+) lets an app **start** a foreground location service only while it is on
screen. expo-location enforces this strictly: `startLocationUpdatesAsync` with a
`foregroundService` option throws `ForegroundServiceStartNotAllowedException` from the
background, even when the service is already running and only the interval changes
(`LocationModule.kt`). Every tier change made from a geofence event or a connectivity
change was therefore refused.

What Android does allow: reconfiguring a service that is already running. Re-registering
the task without the `foregroundService` option makes `LocationTaskConsumer.setOptions`
restart only the location request; with the app in the background it leaves the running
service alone. So on Android (`TrackingPort.holdsServiceForJourney`, preference
`continuousTracking`, on by default):

1. **Start alarm** (the app is on screen) starts the service at once.
2. The service is held while any alarm is armed, snoozed or ringing; only its request
   changes, from the background if need be (`src/services/location/locationPorts.ts`).
3. It stops when the last alarm ends (stopping is always allowed).

If the service isn't running when a change must be made in the background (after a
reboot, after the OS killed the process, or for a recurring alarm whose time window
opens), updates still run but without a service, and Android throttles them to a few
per hour. The port reports this as `limited`, the engine shows one notification per
journey (never one per event), and retries as soon as the app is on screen.

### Tiers, online and offline

GPS needs no internet. Android's *Balanced* accuracy (Wi-Fi/cell positions resolved by
a network service) and timely geofence callbacks do. The tracking policy
(`src/domain/monitoring/trackingPolicy.ts`) takes a `LocationEnvironment` from the
`ConnectivityPort` (`src/services/network/connectivity.ts`, expo-network):

| Distance | Android, online | Android, offline | iOS |
| --- | --- | --- | --- |
| Far away | **cruise**: held service, low-power position every 2 min (geofences too) | **backup**: GPS every 15 s – 2 min; about half the time to reach the approach ring at the mode's top speed (30 s if unknown) | geofences only |
| Approach | *Balanced*, 150 m filter | GPS, 150 m filter | *Balanced* |
| Final | GPS, 25 m filter | GPS, 25 m filter | GPS |

With `continuousTracking` off, Android far away uses geofences only (like iOS) and the
offline backup tier can only start from the foreground. The engine re-plans on every
location fix, geofence event and connectivity change; the held service keeps the
process alive, so the connectivity listener keeps working with the screen locked. The
signal-loss warning runs only in the approach and final tiers. One-off position reads
(`getCurrentFix`) use `expo-location/next` `getPosition` with a timeout and a maximum
cached age, so they never hang waiting for network positioning.

Why not geofences alone? Geofence callbacks can be delayed by 1–3 minutes and are
measured with coarse signals. A train at 100 km/h covers 3–5 km in that time, so a
1 km arrival radius could be missed entirely. The approach ring is sized from the
travel mode's speed (and observed speed) so precise tracking starts *before* the
latency can matter. Why not GPS alone? Continuous GPS for an hour-long journey drains
the battery and the OS may kill it anyway.

The **arrival geofence remains registered** throughout, so if precise tracking cannot
start (e.g. Android refuses to start a foreground service from the background), the
OS geofence still triggers the alarm. Every layer is a fallback for the one above it.

### iOS extra safety net
On iOS a small native module (`modules/nearyet-native`, Swift) also schedules a
`UNLocationNotificationTrigger` for each arrival ring. The system delivers that
notification itself — even if the app was force-quit or only "When In Use" location
was granted. It shares its identifier with the app's own arrival notification, so the
user never gets duplicates. Android needs no equivalent: Expo's TaskManager already
re-registers geofences after reboot/app update (`BOOT_COMPLETED`,
`MY_PACKAGE_REPLACED` receivers, verified in `expo-task-manager` source).

### Region budget
iOS allows 20 monitored regions per app. The planner (`src/domain/monitoring/regionPlanner.ts`)
allocates by priority — arrival rings, then approach rings, then early rings — inside
a fixed budget, and active alarms are capped (`MAX_ACTIVE_ALARMS`). Android's limit
(100) is never reached.

## 3. Event flow

```
 OS geofence / location update / notification tap / app open / UI action
                        │
                        ▼
   src/background/tasks.ts  (TaskManager.defineTask at module scope)
                        │
                        ▼
   MonitoringEngine  (src/engine)  ── serialised by a mutex ──┐
     1. hydrate stores from storage (needed in headless boots) │
     2. reduce each alarm: domain/alarm/reducer.ts (pure)      │
     3. apply effects through ports (notify, schedule, history)│
     4. sync: plan regions + tracking tier, diff, apply        │
                        │                                      │
                        ▼                                      │
     LocationPort / NotificationPort / RegionBackupPort  ◄─────┘
```

* The **domain layer** (`src/domain`) is pure TypeScript with no React Native imports:
  geodesy, coordinate/link parsing, the alarm state machine, smart radius, region
  planning, tracking policy, recurrence. It is fully unit tested.
* The **engine** coordinates domain logic with platform **ports**
  (`src/engine/ports.ts`). Ports are interfaces; `src/services` holds the Expo-backed
  implementations. Tests and the dev simulator use the same engine.
* **Effects are data.** The reducer returns `{ alarm, effects }`; the engine executes
  effects. This keeps transitions deterministic, testable and free of duplicate alarms.

## 4. Alarm state machine (per alarm)

```
 armed ──(early ring)──► armed (early warned)
   │
   ├─(arrival)──► ringing ──ack──► done (one-off)  ──► history
   │                  │       └──► armed, waiting-for-exit (recurring)
   │                  ├─snooze(time)──► snoozed ──(time up)──► ringing
   │                  └─snooze(closer)─► armed with smaller radius
   ├─pause──► paused ──resume──► armed
   └─cancel──► cancelled ──► history
```

Duplicate-alarm protection:
* Only `armed → ringing` produces a ring effect; repeated enter events are no-ops.
* Both platforms re-report the current inside/outside state whenever regions are
  (re)registered; the reducer is idempotent so this is harmless.
* Recurring alarms re-arm only after the user **exits** the radius by a margin
  (hysteresis) and ring at most once per active day, inside an optional time window.

Inaccurate fixes:
* Fixes older than 2 minutes or with implausible implied speed (> 350 m/s) are dropped.
* A fix is `inside` only if `distance + accuracy ≤ r` or (`distance ≤ r` and
  `accuracy ≤ max(r, 100 m)`). Ambiguous fixes must agree twice before ringing.
* A geofence ENTER for the arrival ring is cross-checked against a *cached* fix
  (no GPS spin-up); if that fix proves we're clearly outside, it is ignored and the
  tracker switches to the final tier instead.

## 5. Alerting

| | Android | iOS |
| --- | --- | --- |
| Arrival | MAX-importance channel, `USAGE_ALARM` audio (alarm volume stream), custom sound, vibration, public on lock screen, `bypassDnd` requested | Time-sensitive notification with custom sound |
| Sleep mode | Follow-up alerts every 30 s for 5 min (`setAlarmClock` delivery when exact alarms are allowed) until acknowledged | Same follow-ups, time-sensitive |
| In app | Looping alarm sound (expo-audio) + vibration pattern on the Alarm screen | Same |
| Early warning | HIGH-importance channel, gentle chime | Active notification, chime |

Channel sound/vibration are immutable on Android, so channels are keyed by
`(sound, vibration)` and created lazily. Silent mode / Do Not Disturb are respected
where the OS enforces them; the app says so rather than promising otherwise.

**Signal-loss watchdog** — while tracking is active the engine keeps one notification
scheduled a few minutes in the future and pushes it back each time a good fix arrives.
If fixes stop (tunnel, underground metro) the OS delivers it with no app code running.
Zero polling, zero wake-ups.

## 6. State and persistence

* Zustand stores (`src/state`) for alarms, saved places, history and settings, each
  persisted through one generic `createPersistentStore` helper to AsyncStorage with a
  schema version and migration hook.
* History is capped (100 entries); no location trails are stored — only the
  destination, radius and outcome of each alarm.
* High-frequency data (latest fix) stays in memory; storage is written on
  state transitions and at most once per minute for distance snapshots.
* "Delete all data" clears every store, stops all monitoring and cancels all
  scheduled notifications.

## 7. Source layout

```
index.ts                    entry: registers background tasks, then expo-router
app.config.ts               native config (permissions, plugins, sounds)
modules/nearyet-native/     local Expo module (Swift) — iOS location-triggered backup
src/
  app/                      expo-router routes only (thin screens)
  background/               TaskManager task definitions
  config/                   tunable constants (one place to change behaviour)
  domain/                   pure logic: geo, alarm, monitoring, recurrence, parsing
  engine/                   MonitoringEngine + ports + effect runner
  services/                 Expo-backed port implementations, geocoding, storage
  state/                    zustand stores + persistence helper
  features/                 screen-level UI grouped by feature
  ui/                       design system: theme, primitives, map
  dev/                      development-only location simulator
```

Adding a feature normally means: domain types/logic (+ tests) → engine effect or port
if it touches the OS → store field → UI. Each layer depends only on the layers below.

## 8. Mapping and search providers

* **Map**: MapLibre Native (open source) with the free, keyless
  [OpenFreeMap](https://openfreemap.org) vector styles (Positron light, dark).
  OpenStreetMap attribution is shown on every map. Style URLs live in
  `src/config/providers.ts`. Styles are tried in order — preferred, light, then a
  blank canvas built in code — so the rings, pin and your position always draw.
* **Offline maps**: `src/services/maps/offlineAreas.ts` keeps one MapLibre offline
  pack per active alarm and style: the outer ring × 1.5 (1.5–30 km half-width),
  zoom 8–14, capped at 250 tiles (`src/domain/geo/tiles.ts`). Packs are downloaded
  while the app is open and online, and deleted when the alarm ends; *Delete all
  data* resets the offline database.
* **Offline search**: saved places, active alarms and history are searched on the
  device (`src/domain/places/localSearch.ts`, accent- and case-insensitive), shown
  first, and used alone when there is no connection.
* **Search**: [Photon](https://photon.komoot.io) (OSM data, built for search-as-you-type).
  Requests are debounced (≥ 3 characters, 450 ms), cancelled when superseded, cached
  in memory, and identify the app with a generic User-Agent. Nominatim is *not* used for
  autocomplete because its usage policy forbids it. Both providers are swappable via
  the `GeocodingProvider` interface; for heavy production traffic self-host or use a
  commercial plan.
* Google Maps links and raw coordinates are parsed locally; short links
  (`maps.app.goo.gl`) are resolved by following one redirect.
