import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface InfoRowProps {
  label: string;
  value: string;
}

export function InfoRow({ label, value }: InfoRowProps) {
  const theme = useTheme();
  return (
    <View style={styles.infoRow}>
      <AppText variant="caption" color={theme.colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="caption" color={theme.colors.textSecondary} align="right">
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
});
