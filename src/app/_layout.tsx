import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useBootstrap, useRingingRedirect } from '../features/shared/useBootstrap';
import { useOfflineAreas } from '../features/shared/useOfflineAreas';
import { LoadingState } from '../ui/components';
import { ThemeProvider, typography, useTheme } from '../ui/theme';

export default function RootLayout() {
  const ready = useBootstrap();
  return (
    <SafeAreaProvider>
      <ThemeProvider>{ready ? <AppStack /> : <LoadingState />}</ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppStack() {
  const { dark, colors } = useTheme();
  useRingingRedirect();
  useOfflineAreas();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontSize: typography.headline.fontSize, fontWeight: typography.headline.fontWeight },
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="create" options={{ title: 'New alarm', presentation: 'modal' }} />
        <Stack.Screen name="journey/[id]" options={{ title: '' }} />
        <Stack.Screen name="alarm/[id]" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="readiness" options={{ title: 'Alarm readiness', presentation: 'modal' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="dev/simulator" options={{ title: 'Location simulator' }} />
      </Stack>
    </>
  );
}
