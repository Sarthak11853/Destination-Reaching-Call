/**
 * App entry point.
 *
 * Background task executors MUST be defined at module scope before the app renders:
 * when the OS wakes the app for a geofence or location event, the JS bundle boots
 * headless (no UI) and only module-scope code runs. Importing them here guarantees
 * the tasks exist in both headless and normal launches.
 */
import './src/background/tasks';
import 'expo-router/entry';
