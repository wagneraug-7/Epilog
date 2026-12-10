import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 38, md: 46, lg: 52 };
const FONT_SIZES: Record<ButtonSize, number> = { sm: 13, md: 15, lg: 16 };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityHint,
}: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const iconSize = size === 'sm' ? 15 : 18;
  const hasLeading = loading || Boolean(icon);

  const palette = {
    primary: { background: theme.colors.accent, border: theme.colors.accent, text: theme.colors.accentText },
    secondary: { background: theme.colors.surfaceMuted, border: theme.colors.border, text: theme.colors.text },
    ghost: { background: 'transparent', border: theme.colors.border, text: theme.colors.textSecondary },
    danger: { background: theme.colors.dangerSoft, border: theme.colors.dangerSoft, text: theme.colors.danger },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: HEIGHTS[size],
          backgroundColor: palette.background,
          borderColor: palette.border,
          paddingHorizontal: size === 'sm' ? 12 : 18,
          opacity: isDisabled ? 0.5 : pressed ? 0.82 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
      ]}
    >
      {hasLeading ? (
        <View style={[styles.leading, { width: iconSize, height: iconSize }]}>
          {loading ? (
            <ActivityIndicator
              size="small"
              color={palette.text}
              style={{ transform: [{ scale: iconSize / 20 }] }}
            />
          ) : (
            <Ionicons name={icon!} size={iconSize} color={palette.text} />
          )}
        </View>
      ) : null}
      <AppText
        variant="bodyStrong"
        color={palette.text}
        style={{ fontSize: FONT_SIZES[size] }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  leading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
