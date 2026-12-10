import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { requestSearchReset } from '@/state/searchSession';

/** Limpa a busca apenas quando a aba pressionada não está em foco (troca real). */
function listenersForTabSwitch({
  navigation,
}: {
  navigation: { isFocused: () => boolean };
}) {
  return {
    tabPress: () => {
      if (navigation.isFocused()) return;
      requestSearchReset();
    },
  };
}

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.background },
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.tabBar,
          borderTopColor: theme.colors.border,
          borderTopWidth: 1,
          height: (Platform.OS === 'ios' ? 50 : 58) + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        listeners={listenersForTabSwitch}
        options={{
          title: 'Início',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={(color as string | undefined) ?? theme.colors.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        listeners={listenersForTabSwitch}
        options={{
          title: 'Biblioteca',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'albums' : 'albums-outline'}
              size={size}
              color={(color as string | undefined) ?? theme.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Pesquisar',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'search' : 'search-outline'} size={size} color={(color as string | undefined) ?? theme.colors.textMuted} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        listeners={listenersForTabSwitch}
        options={{
          title: 'Configurações',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={size}
              color={(color as string | undefined) ?? theme.colors.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
