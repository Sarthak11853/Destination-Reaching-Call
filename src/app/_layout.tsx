import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useBootstrap, useRingingRedirect } from '../features/shared/useBootstrap';
import { LoadingState } from '../ui/components';
import { ThemeProvider, useTheme } from '../ui/theme';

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
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="create" options={{ title: 'New alarm', presentation: 'modal' }} />
        <Stack.Screen name="journey/[id]" options={{ title: 'Journey' }} />
        <Stack.Screen name="alarm/[id]" options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="readiness" options={{ title: 'Alarm readiness', presentation: 'modal' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="dev/simulator" options={{ title: 'Location simulator' }} />
      </Stack>
    </>
  );
}
