import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { statusLabel } from '@/features/library/domain/status';
import type { LibraryStatus } from '@/types/models';
import { AppText } from './AppText';

export function StatusBadge({ status }: { status: LibraryStatus }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: theme.statusSoftColor(status),
          borderColor: theme.statusSoftColor(status),
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: theme.statusColor(status) }]} />
      <AppText variant="label" color={theme.statusColor(status)} style={styles.text}>
        {statusLabel(status)}
      </AppText>
    </View>
  );
}

export function Badge({
  label,
  color,
  backgroundColor,
}: {
  label: string;
  color?: string;
  backgroundColor?: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: backgroundColor ?? theme.colors.surfaceMuted,
          borderColor: 'transparent',
        },
      ]}
    >
      <AppText variant="label" color={color ?? theme.colors.textSecondary} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
});
