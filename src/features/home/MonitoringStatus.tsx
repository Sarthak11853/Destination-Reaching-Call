import { router } from 'expo-router';
import { useMonitoringHealth } from '../shared/useMonitoringHealth';
import { useReadiness } from '../shared/useReadiness';
import { Banner } from '../../ui/components';
import { useActiveAlarms } from '../../state/hooks';

/** One honest line about what the app is doing right now and what it costs. */
export function MonitoringStatus() {
  const health = useMonitoringHealth();
  const { status, items } = useReadiness();
  const hasAlarms = useActiveAlarms().length > 0;
  const openReadiness = { label: 'Review', onPress: () => router.push('/readiness') };

  if (status === 'blocking') {
    const first = items?.find((i) => i.status === 'blocking');
    return <Banner tone="danger" title={first?.title ?? 'Alarms cannot work yet'} body="Fix this so your alarm can ring." action={openReadiness} />;
  }
  if (health === 'blocked') {
    return (
      <Banner
        tone="warning"
        title="Precise tracking was blocked in the background"
        body="Your alarm is still set and will ring from the system geofence, possibly a little late."
        action={{ label: 'Fix now', onPress: () => router.push('/readiness') }}
      />
    );
  }
  if (!hasAlarms) return null;
  if (status === 'warning') {
    return <Banner tone="warning" title="Alarm reliability could be better" body="A setting may delay your alarm." action={openReadiness} />;
  }
  return health === 'tracking' ? (
    <Banner tone="info" title="Watching your approach" body="Location is being checked more often because you're getting close." />
  ) : (
    <Banner tone="success" title="Monitoring in low-power mode" body="Your phone's geofencing watches for your destination. GPS turns on only when you get close." />
  );
}
