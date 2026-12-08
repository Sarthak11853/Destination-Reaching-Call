# NearYet — destination arrival alarm

NearYet wakes you up before your stop. Pick a destination, choose how close you want
to be warned, put the phone in your pocket — NearYet rings when you get there, with
the screen locked or another app open.

* **Battery aware.** Far away, iOS relies on a geofence and NearYet's code doesn't run.
  Android keeps one low-power location service for the trip (Android won't let it start
  later from the background), using Wi-Fi/cell positions every 2 minutes while online.
  Full GPS runs only in the last minute or so of travel, or every 15 s – 2 min while
  offline. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
* **Private.** No account, no server, no analytics. Your location is never uploaded or
  stored as a trail; only destinations, saved places and a capped alarm history are kept
  on the device. *Settings → Delete all data* removes everything.
* **Works offline.** Alarm logic, GPS, sounds and storage are on-device. On Android
  the location service starts with the alarm and stays for the whole trip, switching to
  GPS every 15 s – 2 min when there's no internet; search falls back to your saved and
  recent places, and the map around each active alarm is kept for offline use. GPS
  still needs a view of the sky (see LIMITATIONS).
* **Honest.** The readiness check tells you exactly what could stop an alarm from
  ringing on *your* phone. See [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Features

| Area | What you get |
| --- | --- |
| Destination | Search (OpenStreetMap / Photon) with saved and recent places first (and offline), drop or drag a pin, paste coordinates (decimal or DMS), `geo:` URIs, or Google Maps links (full links parsed offline, short links resolved with one request) |
| Radius | 100 m – 20 km on a log-scale slider, drawn on the map; **smart radius** from travel mode, warning minutes, observed speed and GPS accuracy |
| Travel modes | Walk, bicycle, car, bus, metro, train — they tune smart radius, tracking lead distance and implausible-fix filtering |
| Alerts | Custom sound (3 built-in), vibration pattern (4), notification; **sleep mode** repeats until you respond; full-screen in-app alarm |
| Dual stage | Optional **early warning** (gentle chime) before the main alarm |
| Control | Pause, resume, edit, cancel; **snooze** for 1–10 min or **until closer** (halves the remaining distance) |
| Multiple alarms | Up to 6 at once (iOS region budget); one-off alarms deactivate after arrival |
| Recurring | Weekdays + optional time window (overnight windows supported); rings at most once a day, re-arms after you leave the area |
| Quick alarm | One tap on a saved place on Home starts an alarm with its saved radius and mode |
| Places & history | Favourites with rename/delete, history grouped by day with one-tap "set again" |
| Safety checks | Readiness check (location services, background and precise location, notifications, exact alarms, battery optimisation, battery saver / Low Power Mode), "already inside radius" warning, low-accuracy warning, **signal-loss warning** (tunnels, underground) |
| Test alarm | Play the chosen sound and vibration before you rely on it |
| Appearance | Light / dark / system, metric / imperial, accessible labels and haptics |

## Requirements

* Node.js 20+ and npm.
* **A development build.** NearYet uses native code that Expo Go does not contain
  (MapLibre, background location, a small Swift module), so Expo Go will **not** work.
* For local native builds: Android Studio (Android SDK 35+) and/or Xcode 16+ on macOS.
  Or build in the cloud with EAS — no local toolchain needed.

## Getting started

```bash
npm install
```

Build and install a development client, either locally:

```bash
npm run android
```

```bash
npm run ios
```

…or with EAS (installs on a real device via internal distribution):

```bash
npx eas-cli@latest build --profile development --platform android
```

Then start the dev server and open the app on the device:

```bash
npm start
```

`APP_VARIANT=development` (set by the EAS `development` profile) installs the app as
**NearYet (Dev)** with a separate bundle id, so it can sit next to a release build.

### Release builds

```bash
npx eas-cli@latest build --profile production --platform all
```

```bash
npx eas-cli@latest submit --profile production --platform all
```

Release builds have Hermes, minification and resource shrinking on; the development
simulator is compiled out (see [docs/TESTING.md](docs/TESTING.md#release-bundle-check)).

### Scripts

| Script | Does |
| --- | --- |
| `npm start` | Metro for the development client |
| `npm run android` / `npm run ios` | Local native build + install (`expo run:*`) |
| `npm run prebuild` | Regenerate `android/` and `ios/` from `app.config.ts` (never edit them by hand) |
| `npm run verify` | Typecheck + lint + unit tests — run before every commit |
| `npm test` | Jest unit tests (domain logic and monitoring engine) |
| `npm run sounds` | Regenerate the bundled alarm sounds (`assets/sounds/*.wav`) |

## Permissions and why they are needed

| Permission | Platform | Why |
| --- | --- | --- |
| Location — while using | both | Show distance, set the "already inside" check, foreground map |
| Location — always / background | both | Geofences and near-destination tracking while the phone is locked. Requested on the onboarding screen, after an in-app explanation. Required on Android. On iOS, with "While Using" only, the system-delivered arrival notification still fires, but approach tracking and early warnings need "Always" (see LIMITATIONS) |
| Notifications | both | The arrival alarm itself |
| Foreground service (location) | Android | Required by Android for location updates in the background; shows "On the way to …" for the whole trip (it can only be started while the app is open, so it starts with the alarm). Settings → *Follow the whole journey* turns this off |
| Exact alarms | Android 12+ | Exact timing for snooze and sleep-mode follow-ups; without it timing is best-effort |
| Boot completed | Android | Restore geofences after a reboot |
| Vibrate | Android | Vibration patterns |
| Network state | Android | Detect offline mode, to switch from network-assisted geofencing to the GPS backup and to show the offline map and search |
| Time-sensitive notifications | iOS entitlement | Lets arrival alerts break through Focus modes you allow |

Blocked explicitly so libraries cannot add them: microphone, overlay, storage, media
playback service.

## Project layout

```
src/
  app/          routes only (Expo Router) — thin files that render feature screens
  background/   TaskManager tasks (geofence + location), registered before the router
  config/       every tunable number, sound catalogue, provider URLs
  domain/       pure TypeScript: geodesy, parsing, alarm state machine, planning (unit tested)
  engine/       MonitoringEngine: runs the state machine and talks to the OS through ports
  services/     Expo-backed implementations of the ports, geocoding, storage, readiness
  state/        zustand stores persisted to AsyncStorage
  features/     screens grouped by feature
  ui/           theme, primitives, map
  dev/          development-only location simulator
modules/nearyet-native/   local Expo module (Swift): iOS location-triggered backup notification
```

Adding a feature usually means: domain logic + test → engine effect or port if it
touches the OS → store field → screen. The architecture document explains each layer.

## Third-party services and attribution

* **Map tiles:** [OpenFreeMap](https://openfreemap.org), rendered with
  [MapLibre Native](https://maplibre.org). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), shown on every map.
* **Search:** [Photon](https://photon.komoot.io) by komoot (OpenStreetMap data). The
  public instance is for fair, non-heavy use; requests are debounced, cached and
  cancelled when superseded. For production scale, point `src/config/providers.ts` at
  a self-hosted Photon or a commercial provider — nothing else changes.
* No Google APIs are called. Google Maps *links* are parsed locally; short links are
  expanded by following one HTTP redirect.

## Documentation

* [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — monitoring design, state machine, alerting, persistence
* [docs/TESTING.md](docs/TESTING.md) — unit tests, simulator, mock locations, device test plan, battery measurement
* [docs/RUN_IN_CODESPACES.md](docs/RUN_IN_CODESPACES.md) — beginner guide: build and install from GitHub Codespaces
* [docs/LIMITATIONS.md](docs/LIMITATIONS.md) — what no app can guarantee, and what is not yet verified
