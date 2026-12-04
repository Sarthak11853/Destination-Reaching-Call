import { Tabs } from 'expo-router/tabs';
import { Icon, type IconName } from '../../ui/components';
import { useTheme } from '../../ui/theme';

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ focused }: { focused: boolean }) => <Icon name={focused ? icon : (`${icon}-outline` as IconName)} size={24} color={focused ? 'primary' : 'textMuted'} />,
});

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen name="index" options={tab('Alarms', 'alarm')} />
      <Tabs.Screen name="places" options={tab('Places', 'star')} />
      <Tabs.Screen name="history" options={tab('History', 'time')} />
      <Tabs.Screen name="settings" options={tab('Settings', 'settings')} />
    </Tabs>
  );
}
