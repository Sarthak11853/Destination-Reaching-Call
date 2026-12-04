import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { checkReadiness, type ReadinessItem, type ReadinessStatus, worstStatus } from '../../services/readiness';
import { useAppActive } from './useAppActive';

/** Re-checks whenever the screen regains focus or the user returns from Settings. */
export function useReadiness() {
  const [items, setItems] = useState<ReadinessItem[] | null>(null);
  const focused = useIsFocused();
  const active = useAppActive();

  const refresh = useCallback(
    () =>
      checkReadiness()
        .catch((e: unknown): ReadinessItem[] => {
          console.warn('[readiness]', e);
          return [];
        })
        .then(setItems),
    [],
  );

  useEffect(() => {
    if (focused && active) void refresh();
  }, [focused, active, refresh]);

  const status: ReadinessStatus | null = items ? worstStatus(items) : null;
  return { items, status, refresh };
}
