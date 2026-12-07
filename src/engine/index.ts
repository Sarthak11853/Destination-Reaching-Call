import { notificationAlerts } from '../services/alerts/notificationAlerts';
import { regionBackups } from '../services/alerts/regionBackups';
import { expoGeofences, expoTracking } from '../services/location/locationPorts';
import { connectivity } from '../services/network/connectivity';
import { MonitoringEngine } from './MonitoringEngine';

/**
 * The single engine instance for this JS runtime. Background tasks and UI share it,
 * so its mutex serialises everything that happens in the process.
 */
export const engine = new MonitoringEngine({
  geofences: expoGeofences,
  tracking: expoTracking,
  alerts: notificationAlerts,
  backups: regionBackups,
  connectivity,
  now: Date.now,
});

export type { MonitoringHealth, UserAlarmAction } from './MonitoringEngine';
