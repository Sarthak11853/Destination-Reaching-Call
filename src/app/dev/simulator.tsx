import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

/**
 * Development-only route. Metro constant-folds `__DEV__ ? require(...) : null` to `null`
 * in release builds *before* collecting dependencies, so the simulator code is not
 * shipped (verified by grepping the exported bundle — see docs/TESTING.md).
 */
const SimulatorScreen: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would ship the simulator in release builds
    (require('../../dev/SimulatorScreen') as typeof import('../../dev/SimulatorScreen')).SimulatorScreen
  : null;

export default function SimulatorRoute() {
  return SimulatorScreen ? <SimulatorScreen /> : <Redirect href="/" />;
}
