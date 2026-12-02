import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  eyebrow?: string;
}

export function ScreenHeader({ title, subtitle, right, eyebrow }: ScreenHeaderProps) {
  const theme = useTheme();
  return (
    <View style={[styles.container, { marginBottom: theme.spacing.xl }]}>
      <View style={styles.textColumn}>
        {eyebrow ? (
          <AppText variant="overline" color={theme.colors.accent} style={styles.eyebrow}>
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="display" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={theme.colors.textMuted} style={styles.subtitle}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    marginBottom: 2,
  },
  subtitle: {
    marginTop: 4,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingBottom: 2,
  },
});
