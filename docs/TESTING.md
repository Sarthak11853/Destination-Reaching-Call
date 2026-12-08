# Testing NearYet

Location alarms fail in ways a desk cannot reproduce: Doze, tunnels, reboots, OEM
battery managers. Testing therefore happens in four layers, from cheap and fast to
slow and real. **Nothing replaces the device test plan (layer 4) before a release.**

| Layer | Tool | What it proves |
| --- | --- | --- |
| 1. Unit tests | Jest | Domain logic and the monitoring engine are correct and idempotent |
| 2. In-app simulator | Dev build | The whole engine → notification → UI path, without moving |
| 3. Mock locations | Emulator / iOS Simulator | Real OS geofencing and background tasks |
| 4. Device test plan | Physical phones | Real-world reliability, latency, battery |

## 1. Unit tests

```bash
npm run verify
```

This runs `tsc --noEmit`, ESLint and Jest. Every commit should pass it.

| Suite | Covers |
| --- | --- |
| `src/domain/__tests__/geo.test.ts` | Haversine distance, destination point, circle polygon, validation |
| `src/domain/__tests__/parseLocationInput.test.ts` | Decimal and DMS coordinates, `geo:` URIs, Google Maps URL formats, short-link detection |
| `src/domain/__tests__/smartRadius.test.ts` | Radius clamping/rounding, smart radius per travel mode, accuracy padding |
| `src/domain/__tests__/reducer.test.ts` | Alarm state machine: ring once, idempotent re-entry, ambiguous fixes, cached-fix veto, snooze (time and closer), pause/resume, edit, recurring windows and exit hysteresis |
| `src/domain/__tests__/monitoring.test.ts` | Ring ids, region planning and budget priority, tracking tiers and hysteresis, fix filtering, recurrence windows across midnight |
| `src/engine/__tests__/MonitoringEngine.test.ts` | Engine with fake ports: full journey (geofences → balanced → GPS → ring → cleanup), start near the destination, fallback when tracking is blocked, snooze re-ring, concurrent OS events ring exactly once, restart from persisted state (headless boot), delete-all |

The domain layer has no React Native imports, so these run in about a second.

## 2. In-app location simulator (development builds only)

*Settings → Location simulator (dev)*, or the link on Home in a dev build.

* **Simulated journey** — choose a start distance (2–25 km) and a speed-up (1–10× the
  travel mode's typical speed). The simulator feeds fixes into the *same*
  `engine.handleLocationFixes` entry point the background task uses, so you see tier
  changes, the early warning, the arrival notification and the Alarm screen.
* **Raw OS events** — fire approach, early or arrival geofence ENTER events directly.
  Fire *Arrival* twice to check that no duplicate alarm rings.
* **Inaccurate fix** — sends a 1.5 km-accuracy fix inside the radius: one alone must
  **not** ring; two in a row should.

The simulator does not exercise OS geofencing, background wake-ups or Doze. Use
layers 3 and 4 for those.

### Release bundle check

The simulator must not ship. After changing `src/app/dev/simulator.tsx`, verify:

```bash
npx expo export --platform android --output-dir /tmp/nearyet-export
```

```bash
strings /tmp/nearyet-export/_expo/static/js/android/*.hbc | grep -c "Simulated journey"
```

The count must be `0`.

## 3. Mock locations on emulators

Install a development build on the emulator or simulator first (`npm run android` /
`npm run ios`). Grant location **Allow all the time** / **Always**.

### Android emulator

Set a single position. Note that the argument order is **longitude, then latitude**:

```bash
adb emu geo fix -0.1276 51.5072
```

For a moving journey, open *Extended controls (⋯) → Location → Routes*. Plan or import
a route (GPX/KML), set playback speed (1×–5×) and press *Play route*. Lock the
emulator screen once monitoring starts.

Useful inspection commands:

```bash
adb shell dumpsys location
```

This shows active location requests: the provider, interval, and whether NearYet is
currently requesting at all. When far away there should be **no** NearYet request
except geofences.

```bash
adb shell dumpsys activity services com.nearyet.app.dev
```

This shows whether the location foreground service is running. It should run only in
the approach and final tiers.

### iOS Simulator

* *Features → Location → Custom Location…* sets a single point.
* *Features → Location → Freeway Drive* simulates a moving car.
* From the command line (Xcode 14+), a route at a given speed in m/s:

```bash
xcrun simctl location booted start --speed=25 51.5400,-0.1500 51.5072,-0.1276
```

```bash
xcrun simctl location booted clear
```

* In Xcode, a `.gpx` file added to the scheme (*Run → Options → Default Location*)
  replays a recorded track.

The iOS Simulator delivers region events, but timing differs from devices and it
doesn't model cell/Wi-Fi positioning. Use it for logic, not for latency.

## 4. Device test plan

Run this on at least one recent Pixel or Samsung (Android 14+) and one iPhone
(iOS 17+). Add a Xiaomi, OPPO or Huawei device if you can: their battery managers are
the most aggressive. Use a **release** build (`eas build --profile preview`), because
dev builds keep Metro connections alive and change power behaviour.

For each case: set an alarm, lock the phone, travel, and record **expected vs actual**
and **ring distance** (Journey screen / History).

| # | Scenario | How | Expected |
| --- | --- | --- | --- |
| 1 | Screen locked | Lock immediately after starting | Rings within the radius; full sound and vibration |
| 2 | App in background | Open another app (video, browser) | Rings; notification over the other app |
| 3 | App swiped away (Android) | Remove from recents | Rings (geofence and service survive task removal) |
| 4 | Force-stopped (Android) | *Settings → Apps → Force stop* | **Does not ring** until the app is opened again. This is an OS rule (see LIMITATIONS) |
| 5 | Force-quit (iOS) | Swipe up in app switcher | Region monitoring relaunches the app; the location-triggered backup notification also fires |
| 6 | Reboot | Restart the phone mid-journey, don't open NearYet | Android: geofences restored at boot. iOS: regions persist. Rings |
| 7 | No internet | Start the alarm, lock the phone, then switch on airplane mode with location on (or Wi-Fi and mobile data off). Don't open NearYet again | Rings; the “On the way to …” notification stays the whole trip; no “Tap once…” notification appears |
| 7b | Offline from the start | Set an alarm with no connection at all (saved place or pasted coordinates) | Search lists saved and recent places; alarm starts within ~10 s; rings |
| 7c | Reboot mid-trip | Start an alarm, restart the phone, don't open NearYet | One “Tap once to keep following your trip” notification; after opening NearYet, Journey shows normal tracking |
| 8 | Weak GPS | Bus or train interior, dense city | Rings, possibly late; no false ring from a single bad fix |
| 9 | No GPS (tunnel or metro) | Underground segment near the destination | Signal-loss warning after about 6 minutes without fixes; rings on the first good fix inside |
| 10 | Battery saver | Android: battery saver on; iOS: Low Power Mode | Readiness warns; alarm still rings (geofence latency may grow) |
| 11 | Permission revoked | Change location to "While using" or "Never" mid-journey | Readiness shows blocking; Home banner; no crash |
| 12 | Already inside | Set alarm while within radius | Confirmation dialog; if started anyway, rings once immediately |
| 13 | High speed | Train or motorway (100+ km/h), 1–2 km radius | Rings **before** reaching the radius edge thanks to the approach ring; measure distance at ring |
| 14 | Boundary jitter | Walk in and out across the edge repeatedly | One-off: rings once only. Recurring: re-arms only after leaving radius × 1.2 + 100 m |
| 15 | Overlapping alarms | Two alarms whose radii overlap | Each rings once; Alarm screen handles both in turn |
| 16 | Snooze | Snooze 2 min, lock phone | Rings again after about 2 min (exact if "Alarms & reminders" is allowed) |
| 17 | Snooze until closer | From a ring at 1 km | Rings again at about 500 m |
| 18 | Sleep mode | Don't respond to the ring | Follow-up alerts every 30 s for 5 minutes |
| 19 | Silent / DND | Ringer silent, DND on | Android: alarm-stream sound if DND allows alarms. iOS: time-sensitive banner; sound depends on silent switch and Focus. **Document actual behaviour; do not expect a bypass** |
| 20 | Recurring | Weekday alarm with time window | Rings only inside the window, once per day; not when the window opens while you're already inside |
| 21 | Delete all data | Settings → Delete all data | All alarms stop, notifications cancelled, foreground service gone (`dumpsys` shows no request) |

Also measure geofence latency: note the distance inside the radius at which each ring
happened. Typical values are a few hundred metres for walking and up to a few
kilometres for fast trains when the approach tier could not start.

## 5. Measuring battery, memory and storage

Claims about battery use must come from these measurements on physical devices, not
from estimates. Record device, OS version, journey length and mode.

### Battery — Android

Reset statistics, unplug, do the journey, then capture a bug report:

```bash
adb shell dumpsys batterystats --reset
```

```bash
adb bugreport nearyet-journey.zip
```

Load the zip into [Battery Historian](https://github.com/google/battery-historian).
Check NearYet's entry for:

* **GPS time** — should cover only the final minutes before arrival;
* **wakelocks** and **foreground service** time;
* **estimated power use** (mAh).

Compare a 1-hour journey with no alarm against the same journey with one alarm.
To test Doze without waiting an hour:

```bash
adb shell dumpsys deviceidle force-idle
```

```bash
adb shell dumpsys deviceidle unforce
```

### Battery — iOS

* On the device: *Settings → Developer → Logging → Energy*, start recording, do the
  journey, stop, then import the log into Instruments (*Energy Log*) on a Mac.
* Xcode → *Window → Organizer → Energy* shows field reports from TestFlight users.
* *Settings → Battery* shows per-app background use after a day of real use.

### Memory

```bash
adb shell dumpsys meminfo com.nearyet.app
```

Look at *TOTAL PSS* during a journey (app in the background) and on the map screen.
On iOS use the Xcode memory gauge or Instruments → *Allocations* / *Leaks*. Background
wake-ups should not grow memory over a long journey.

### Storage

* App size: *Settings → Apps → NearYet → Storage* (Android) or *iPhone Storage* (iOS).
* Data size in a debuggable build (AsyncStorage lives in the `RKStorage` database on
  Android):

```bash
adb shell run-as com.nearyet.app.dev du -sh databases files
```

The stores are bounded (history 100 entries, places 200) and do not hold location
trails, so data should stay well under 1 MB.

## Reporting a reliability bug

Include the device model, OS version, travel mode, radius, distance at ring (or "did
not ring"), the readiness check state and battery saver state. Logs from
`adb logcat | grep -i nearyet` (Android) or the Xcode console (iOS) help most.
