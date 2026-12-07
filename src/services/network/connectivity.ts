import * as Network from 'expo-network';
import { useNetworkState } from 'expo-network';
import { Platform } from 'react-native';
import type { ConnectivityPort } from '../../engine/ports';

/**
 * Whether the phone can reach the internet. Kept current by a native listener (no
 * polling). Unknown states count as online: assuming "offline" by mistake would switch on
 * GPS for nothing, while the cost of the opposite mistake is covered elsewhere.
 */
const isOnlineState = (s: Network.NetworkState) => s.isConnected !== false && s.isInternetReachable !== false;

let online: boolean | null = null;
let subscription: { remove(): void } | null = null;
const listeners = new Set<(online: boolean) => void>();

function ensureListener() {
  if (subscription) return;
  subscription = Network.addNetworkStateListener((state) => {
    const next = isOnlineState(state);
    if (next === online) return;
    online = next;
    listeners.forEach((l) => l(next));
  });
}

export async function isOnline(): Promise<boolean> {
  ensureListener();
  if (online == null) {
    online = await Network.getNetworkStateAsync()
      .then(isOnlineState)
      .catch(() => true);
  }
  return online;
}

/** Calls `listener` when connectivity changes. Returns an unsubscribe function. */
export function onConnectivityChange(listener: (online: boolean) => void): () => void {
  ensureListener();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook for the UI. */
export function useOnline(): boolean {
  return isOnlineState(useNetworkState());
}

/**
 * Android resolves Wi-Fi and cell positions through Google's servers, so without
 * internet its geofences and battery-saving location go quiet. iOS keeps working offline.
 */
export const connectivity: ConnectivityPort = {
  async coarseLocationAvailable() {
    return Platform.OS !== 'android' || (await isOnline());
  },
};
