import { Tabs } from 'expo-router/tabs';
import { StyleSheet } from 'react-native';
import { Icon, type IconName } from '../../ui/components';
import { useTheme } from '../../ui/theme';

const tab = (title: string, icon: string) => ({
  title,
  tabBarIcon: ({ focused }: { focused: boolean }) => <Icon name={(focused ? icon : `${icon}-outline`) as IconName} size={23} color={focused ? 'primary' : 'textFaint'} />,
});

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, elevation: 0 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={tab('Alarms', 'navigate')} />
      <Tabs.Screen name="places" options={tab('Places', 'bookmark')} />
      <Tabs.Screen name="history" options={tab('History', 'time')} />
      <Tabs.Screen name="settings" options={tab('Settings', 'settings')} />
    </Tabs>
  );
}
