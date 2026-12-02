import React from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export interface InputProps extends TextInputProps {
  label?: string;
  helper?: string;
  error?: string | null;
  required?: boolean;
  containerStyle?: object;
}

export function Input({
  label,
  helper,
  error,
  required,
  containerStyle,
  style,
  ...rest
}: InputProps) {
  const theme = useTheme();
  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <AppText variant="label" color={theme.colors.textSecondary} style={styles.label}>
          {label}
          {required ? <AppText color={theme.colors.danger}> *</AppText> : null}
        </AppText>
      ) : null}
      <TextInput
        accessibilityLabel={rest.accessibilityLabel ?? label}
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.accent}
        {...rest}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor: error ? theme.colors.danger : theme.colors.border,
            color: theme.colors.text,
            minHeight: rest.multiline ? 96 : 48,
            paddingTop: rest.multiline ? 12 : 0,
            textAlignVertical: rest.multiline ? 'top' : 'center',
          },
          style,
        ]}
      />
      {error ? (
        <AppText variant="caption" color={theme.colors.danger} style={styles.helper}>
          {error}
        </AppText>
      ) : helper ? (
        <AppText variant="caption" color={theme.colors.textMuted} style={styles.helper}>
          {helper}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    marginLeft: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  helper: {
    marginLeft: 2,
  },
});
