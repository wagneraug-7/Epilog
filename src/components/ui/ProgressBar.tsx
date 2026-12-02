import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export interface ProgressBarProps {
  value: number;
  color?: string;
  height?: number;
  accessibilityLabel?: string;
}

export function ProgressBar({ value, color, height = 6, accessibilityLabel }: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? 'Progresso'}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={[
        styles.track,
        { height, backgroundColor: theme.colors.surfaceMuted, borderRadius: height / 2 },
      ]}
    >
      <View
        style={{
          width: `${clamped}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: color ?? theme.colors.accent,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
});
