import { router } from 'expo-router';
import { Notice, StatusDot } from '../../ui/components';
import { monitoringLine } from '../shared/presentation';
import { useMonitoringHealth } from '../shared/useMonitoringHealth';
import { useReadiness } from '../shared/useReadiness';

/** A setting that stops alarms gets a notice; otherwise one quiet status line. */
export function ReadinessNotice() {
  const { status, items } = useReadiness();
  if (status !== 'blocking') return null;
  const first = items?.find((i) => i.status === 'blocking');
  return (
    <Notice
      tone="danger"
      title={first?.title ?? 'Alarms can’t ring yet'}
      body="Fix this so your alarm can ring."
      action={{ label: 'Review', onPress: () => router.push('/readiness') }}
    />
  );
}

export function MonitoringLine() {
  const line = monitoringLine(useMonitoringHealth());
  return line ? <StatusDot tone={line.tone} label={line.label} /> : null;
}
