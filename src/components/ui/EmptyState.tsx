import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onActionPress?: () => void;
  secondaryActionLabel?: string;
  secondaryActionIcon?: keyof typeof Ionicons.glyphMap;
  onSecondaryActionPress?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  message,
  actionLabel,
  actionIcon,
  onActionPress,
  secondaryActionLabel,
  secondaryActionIcon,
  onSecondaryActionPress,
  compact = false,
}: EmptyStateProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          padding: compact ? 18 : 26,
        },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: theme.colors.accentSoft }]}>
        <Ionicons name={icon} size={22} color={theme.colors.accent} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" align="center">
          {title}
        </AppText>
        <AppText variant="caption" color={theme.colors.textMuted} align="center">
          {message}
        </AppText>
      </View>
      {actionLabel && onActionPress ? (
        <Button
          label={actionLabel}
          icon={actionIcon}
          onPress={onActionPress}
          variant="secondary"
          size="sm"
        />
      ) : null}
      {secondaryActionLabel && onSecondaryActionPress ? (
        <Button
          label={secondaryActionLabel}
          icon={secondaryActionIcon}
          onPress={onSecondaryActionPress}
          variant="ghost"
          size="sm"
        />
      ) : null}
    </View>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}

export function ErrorState({
  title = 'Algo deu errado',
  message,
  onRetry,
  compact = false,
}: ErrorStateProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.dangerSoft,
          borderColor: theme.colors.dangerSoft,
          padding: compact ? 18 : 24,
        },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: theme.colors.surface }]}>
        <Ionicons name="alert-circle-outline" size={22} color={theme.colors.danger} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" align="center">
          {title}
        </AppText>
        <AppText variant="caption" color={theme.colors.textSecondary} align="center">
          {message}
        </AppText>
      </View>
      {onRetry ? (
        <Button label="Tentar novamente" onPress={onRetry} variant="secondary" size="sm" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    gap: 4,
    alignItems: 'center',
  },
});
