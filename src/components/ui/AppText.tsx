import React from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type TextVariant =
  | 'display'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'label'
  | 'overline';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: string;
  align?: 'left' | 'center' | 'right';
}

export function AppText({
  variant = 'body',
  color,
  align = 'left',
  style,
  children,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const variantStyle = VARIANT_STYLES[theme.mode][variant];

  return (
    <Text
      {...rest}
      style={[
        { color: color ?? theme.colors.text, textAlign: align },
        variantStyle,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const VARIANT_STYLES = {
  dark: StyleSheet.create({
    display: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
    title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3 },
    subtitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
    bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
    label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.3 },
    overline: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
  }),
  light: StyleSheet.create({
    display: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
    title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3 },
    subtitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
    bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
    label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.3 },
    overline: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '700',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
  }),
};
