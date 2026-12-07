import * as Notifications from 'expo-notifications';
import { type Href, router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { engine } from '../../engine';
import { ensureNotificationSetup } from '../../services/alerts/notificationAlerts';
import { handleNotificationResponse, installForegroundHandler } from '../../services/alerts/notificationResponses';
import { onConnectivityChange } from '../../services/network/connectivity';
import { useRingingAlarm } from '../../state/hooks';
import { hydrateAll } from '../../state/stores';

/** Loads state, installs notification handling and re-syncs monitoring on launch. */
export function useBootstrap(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    installForegroundHandler();
    let mounted = true;
    (async () => {
      await hydrateAll();
      if (mounted) setReady(true);
      await ensureNotificationSetup().catch((e) => console.warn('[bootstrap] notifications', e));
      // Recover anything the OS dropped while we weren't looking (force-stop, permission change).
      await engine.reconcile().catch((e) => console.warn('[bootstrap] reconcile', e));
    })();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void engine.tick();
    });
    // Losing or regaining internet changes what Android can detect on its own; the engine
    // re-plans (switching the offline GPS backup on or off).
    const offConnectivity = onConnectivityChange(() => void engine.tick());
    return () => {
      mounted = false;
      appState.remove();
      offConnectivity();
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const open = async (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const route = await handleNotificationResponse(response);
      await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      if (route) router.navigate(route as Href);
    };
    // Cold start from a notification tap, then taps while running.
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => void open(r));
    return () => sub.remove();
  }, [ready]);

  return ready;
}

/** Whenever an alarm is ringing, the Alarm screen is shown — whatever triggered it. */
export function useRingingRedirect() {
  const ringing = useRingingAlarm();
  const pathname = usePathname();
  useEffect(() => {
    if (ringing && !pathname.startsWith('/alarm/')) {
      router.push({ pathname: '/alarm/[id]', params: { id: ringing.id } });
    }
  }, [ringing, pathname]);
}
