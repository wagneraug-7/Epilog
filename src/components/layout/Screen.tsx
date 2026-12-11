import React from 'react';
import {
  ScrollView,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

export interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  safeTop?: boolean;
  /** Sobrepõe o recuo superior (usado por telas com cabeçalho que já aplica a safe area). */
  topPadding?: number;
  padded?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  scroll = true,
  safeTop = true,
  topPadding,
  padded = true,
  refreshControl,
  contentContainerStyle,
  style,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  if (scroll) {
    return (
      <ScrollView
        style={[{ flex: 1, backgroundColor: theme.colors.background }, style]}
        contentContainerStyle={[
          padded && { paddingHorizontal: 20 },
          {
            paddingTop: topPadding ?? (safeTop ? insets.top + 8 : 12),
            paddingBottom: Math.max(32, insets.bottom + 24),
          },
          contentContainerStyle,
        ]}
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: theme.colors.background,
          paddingTop: topPadding ?? (safeTop ? insets.top : 0),
        },
        padded && { paddingHorizontal: 20 },
        style,
      ]}
    >
      {children}
    </View>
  );
}
