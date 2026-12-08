# Limitations — what NearYet can and cannot guarantee

A travel alarm that over-promises is worse than none: people trust it and sleep. This
page lists every known limit honestly. The in-app readiness check and the
*Settings → What NearYet can't do* card cover the same ground for users.

## Operating-system rules no app can bypass

### Force stop (Android)
*Settings → Apps → NearYet → Force stop* puts the app into the "stopped" state.
Android then removes its geofences, cancels its scheduled notifications and won't
deliver boot or geofence events until the user opens the app again. **A force-stopped
app cannot ring.** Swiping the app away from recents is *not* a force stop, and
monitoring continues after it.

Some manufacturers (notably Xiaomi, Huawei, OPPO/realme/OnePlus and some Samsung
configurations) apply force-stop-like behaviour from their battery managers. The
readiness check asks for the battery-optimisation exemption, and
[dontkillmyapp.com](https://dontkillmyapp.com) documents per-brand settings.

### Force quit (iOS)
After a swipe-up force quit, iOS still delivers region events and normally relaunches
the app in the background. In addition, NearYet registers a system-owned
**location-triggered notification** (`UNLocationNotificationTrigger`) for each one-off
alarm. iOS delivers it with no NearYet code running, so it is the last line of
defence. It is a single notification: it plays the selected sound once and does not
repeat like sleep mode.

### Silent mode, Do Not Disturb and Focus
* **iOS:** notification sounds follow the ring/silent switch and the current Focus.
  NearYet sends arrival alerts as *time-sensitive*, which breaks through a Focus only if
  the user allows time-sensitive notifications for it. NearYet does **not** use
  *Critical Alerts*, which need special Apple approval that travel alarms don't
  normally get. With the phone on silent, an arrival notification shows and vibrates
  (if vibration is enabled for silent mode) but makes no sound. The in-app Alarm
  screen plays sound even in silent mode, but only while NearYet is on screen.
* **Android:** arrival notifications use the *alarm* audio stream, so the alarm
  volume applies rather than the ringer volume. NearYet asks to bypass Do Not Disturb,
  but Android applies that only if the user enables *Override Do Not Disturb* for the
  channel, or if DND is set to allow alarms.
* **Both:** nothing can sound with the volume at zero or with notifications blocked.
  Use *Test alarm* before relying on it.

### Location must be on and permitted
NearYet can't detect arrival with location services off, location set to "Never", or
(on Android) without "Allow all the time". On iOS, "While Using" still allows the
system-delivered arrival notification. However, approach tracking, early warnings
and the signal-loss warning need "Always". Revoking a permission mid-journey stops
detection; the app shows this the next time it is opened.

## Accuracy and timing

### Geofence latency
OS geofences are battery-cheap because they are lazy. They are evaluated from
cell/Wi-Fi signals and batched.

* Android typically reports a geofence transition within 0.5–3 minutes. In Doze or
  battery saver it can take longer.
* iOS region monitoring is most reliable for radii of a few hundred metres or more and
  may report entry after you've travelled some way inside.

NearYet starts its own location tracking on an outer *approach* ring sized from the
travel mode (about four minutes of travel ahead), and switches to GPS for the last
minute or so. That compensates for most of this latency. If the OS refuses to start
tracking (see below), the alarm falls back to the arrival geofence alone, which can
ring late. On a fast train that can mean a kilometre or more past the edge of the
radius. For fast modes, use a generous radius; smart radius does this for you.

### Background location limits on Android
Android restricts starting foreground services from the background. If tracking can't
start when the approach geofence fires, NearYet keeps the arrival geofence and shows
a notification asking the user to open the app briefly. It does not silently fail.

### Offline (no mobile data or Wi-Fi)

**What works.** On Android, NearYet starts its location service when you tap *Start
alarm* and keeps it for the whole trip (a notification shows while it runs). Offline it
uses GPS every 15 s to 2 min, more often as you approach, then continuously near the
destination. You don't need to open the app during the trip. iOS positions with GPS
without internet and isn't affected.

**What can still go wrong, honestly:**

* **GPS needs the sky.** Offline there is no network help (A-GPS), so the first fix can
  take from seconds to a few minutes, and inside a metal train carriage, deep in a
  building or underground there may be no fix at all. Nothing can track you without a
  signal; sit near a window, or use a larger radius.
* **The service must already be running.** Android forbids starting it in the
  background. If the phone restarts, or a battery manager kills NearYet mid-trip,
  tracking continues only in a throttled mode (a few updates per hour) until you open
  NearYet once. You get one notification, not repeated ones. Set battery use to
  *Unrestricted* to make this unlikely.
* **Recurring alarms** start their time window in the background, so the same applies
  until NearYet is opened once during the window.
* **Turned off "Follow the whole journey"** (Settings): saves battery, but offline
  tracking can then only start while NearYet is open.
* **Battery.** GPS every 15 s – 2 min costs noticeably more than geofences. It has not
  been measured yet; no figure is claimed.
* **Not yet verified on a phone.** This behaviour follows from the Android and
  expo-location source code; it passed unit tests, but has not been tested on a device.

### No signal: tunnels, underground metro, deep buildings
No GPS fix means no new position. While tracking near a destination, NearYet keeps a
**signal-loss warning** notification scheduled about 6 minutes ahead and pushes it
back on every good fix. If fixes stop, the OS delivers the warning. NearYet still can't
know where you are until a signal returns. Underground metro users should choose the
station *before* theirs, or a larger radius.

### Inaccurate fixes
Fixes that are stale, out of order or physically impossible are discarded. A fix whose
accuracy circle straddles the radius must be confirmed by a second one before the
alarm rings. This prevents false alarms, but in very poor signal it can delay a ring by
one update.

### Straight-line distance
Distances and radii are "as the crow flies", not along the road or track. A route
that curves around the destination can enter the radius earlier or later than the
remaining travel distance suggests.

### Exact timing of snooze and follow-ups (Android 12+)
Snooze re-rings and sleep-mode follow-ups are scheduled notifications. Without the
*Alarms & reminders* permission Android may defer them by several minutes. The
readiness check asks for it.

## Product limits

| Limit | Value | Why |
| --- | --- | --- |
| Active alarms | 6 | iOS allows 20 monitored regions per app, and NearYet keeps a budget of 19. Each alarm uses up to three rings plus the iOS backup. With 6 alarms, every arrival ring and backup fits (12), and the remaining slots go to approach rings, then early rings. More alarms would start dropping the regions that make arrival timely. |
| Radius | 100 m – 20 km | Below about 100 m, geofence and network accuracy can't reliably tell inside from outside. Above 20 km, a "destination" alarm stops making sense. |
| History | 100 entries | Bounded storage; older entries are dropped first. |
| Saved places | 200 | Bounded storage. |
| iOS backup notification | One-off alarms only | A location-triggered notification can't follow a weekday/time schedule, so recurring alarms rely on region monitoring. |
| Custom sounds | 3 bundled sounds | Notification sounds must be bundled in the app (iOS: under 30 s), so arbitrary user files can't be used as notification sounds. |

## Map and search providers

* **OpenFreeMap** (map tiles) and **Photon by komoot** (search) are free public
  services with fair-use expectations and no SLA. Both are OpenStreetMap-based and
  attribution is displayed. For production at scale, self-host Photon and the tile
  server, or switch to a commercial plan, via `src/config/providers.ts`.
* Without internet, search shows only your saved and recent places; pasted
  coordinates and full Google Maps links still work. The map shows the area saved for
  each active alarm (downloaded when the alarm started online), other cached tiles, or
  a plain canvas with the rings and your position. Alarms already set are unaffected.
* Short Google Maps links (`maps.app.goo.gl`) need one network request to expand.
  Google can change its link formats; links that no longer contain coordinates are
  reported as unreadable rather than guessed.

## Not verified in the development environment

This code was written and checked in a Linux container without Android SDK, Xcode or
physical phones. The following passed: TypeScript, ESLint, 70 unit tests, a Hermes
release bundle export, and `expo prebuild` (generated AndroidManifest and Info.plist
inspected). The following still needs verification before release:

1. **Native compilation.** No Gradle (Android) or Xcode (iOS) build was run. In
   particular, the Swift module `modules/nearyet-native` has never been compiled.
2. **Map and search against the live services.** OpenFreeMap and Photon were not
   reachable from the build environment. The dark map style URL is unverified; if it
   fails to load, the map falls back to the light style automatically.
3. **All device behaviour.** None of the scenarios in
   [TESTING.md](TESTING.md#4-device-test-plan) have been run yet: geofence latency,
   Doze, reboot restore, OEM battery managers, DND behaviour, and battery, memory and
   storage figures. No battery numbers are claimed anywhere until they are measured.
4. **Background modes.** A library config plugin adds the iOS `fetch` background mode
   to Info.plist. NearYet doesn't use background fetch. Confirm during App Store
   review preparation whether to keep it.
5. **Store review.** Google Play requires a background-location declaration and a
   video showing the feature. Apple reviews the "Always" location justification.
   The permission strings in `app.config.ts` are written for this, but the
   declarations themselves must be submitted by the publisher.
