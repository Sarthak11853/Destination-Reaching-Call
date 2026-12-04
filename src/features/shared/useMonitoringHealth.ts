import { useEffect, useState } from 'react';
import { engine, type MonitoringHealth } from '../../engine';

export function useMonitoringHealth(): MonitoringHealth {
  const [health, setHealth] = useState(engine.getHealth());
  useEffect(() => engine.onHealthChange(setHealth), []);
  return health;
}
