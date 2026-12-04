import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Single source of native configuration (Continuous Native Generation).
 * Never edit generated `ios/` or `android/` folders by hand — change this file.
 *
 * Permission strings are user-facing: they explain *why* each permission is needed,
 * which both App Store review and Play background-location review require.
 */

const IS_DEV = process.env.APP_VARIANT === 'development';

/**
 * Your Expo project ID, needed for cloud builds (EAS). `npx eas-cli@latest init` creates
 * the project and prints the ID; paste it between the quotes. Leave empty for local builds.
 */
const EAS_PROJECT_ID = '';

const ALARM_SOUNDS = ['./assets/sounds/beacon.wav', './assets/sounds/chime.wav', './assets/sounds/pulse.wav'];

const LOCATION_ALWAYS_REASON =
  'NearYet checks your location in the background only while you have an active arrival alarm, so it can wake you when you approach your stop — even with the screen locked. Your location never leaves your device.';
const LOCATION_WHEN_IN_USE_REASON =
  'NearYet uses your location to show how far you are from your destination and to ring your arrival alarm. Your location never leaves your device.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_DEV ? 'NearYet (Dev)' : 'NearYet',
  slug: 'nearyet',
  scheme: 'nearyet',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: IS_DEV ? 'com.nearyet.app.dev' : 'com.nearyet.app',
    supportsTablet: false,
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_WHEN_IN_USE_REASON,
      NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION_ALWAYS_REASON,
      ITSAppUsesNonExemptEncryption: false,
    },
    entitlements: {
      // Self-service capability (no Apple approval needed). Lets arrival alerts break
      // through Focus modes that the user has configured to allow time-sensitive alerts.
      'com.apple.developer.usernotifications.time-sensitive': true,
    },
  },
  android: {
    package: IS_DEV ? 'com.nearyet.app.dev' : 'com.nearyet.app',
    adaptiveIcon: {
      backgroundColor: '#0B1220',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.VIBRATE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      // User-granted special access; lets snooze and repeat alerts fire on time in Doze.
      // Without it they fall back to best-effort timing (handled in code).
      'android.permission.SCHEDULE_EXACT_ALARM',
    ],
    // Added by library defaults but never used by NearYet: keep the permission list minimal.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS_REASON,
        locationAlwaysPermission: LOCATION_ALWAYS_REASON,
        locationWhenInUsePermission: LOCATION_WHEN_IN_USE_REASON,
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      'expo-notifications',
      {
        color: '#3D7BFF',
        sounds: ALARM_SOUNDS,
        // Local notifications only: no push entitlement, no FCM, no server.
        enableRemoteNotifications: false,
      },
    ],
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    '@maplibre/maplibre-react-native',
    [
      'expo-build-properties',
      {
        android: {
          // Shrinks the release APK/AAB: strips unused code and resources.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    ...config.extra,
    ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
  },
});
