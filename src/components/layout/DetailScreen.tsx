import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { DetailHeader } from './DetailHeader';

export interface DetailScreenProps {
  children: React.ReactNode;
  onBack: () => void;
  title?: string;
  headerRight?: React.ReactNode;
}

export function DetailScreen({ children, onBack, title, headerRight }: DetailScreenProps) {
  const theme = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <DetailHeader onBack={onBack} title={title} right={headerRight} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
