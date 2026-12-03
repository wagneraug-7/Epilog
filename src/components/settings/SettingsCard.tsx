import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';

export type MessageTone = 'success' | 'error' | 'info';

export interface InlineMessage {
  tone: MessageTone;
  text: string;
}

/** Cartão padrão das configurações: título, descrição e corpo. */
export function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <AppText variant="subtitle">{title}</AppText>
        <AppText variant="caption" color={theme.colors.textMuted}>
          {description}
        </AppText>
      </View>
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

/** Feedback inline (sucesso/erro/informação) usado pelas seções de ajustes. */
export function InlineMessageView({ message }: { message: InlineMessage | null }) {
  const theme = useTheme();
  if (!message) return null;
  const toneColor =
    message.tone === 'success'
      ? theme.colors.success
      : message.tone === 'error'
        ? theme.colors.danger
        : theme.colors.textSecondary;
  const backgroundColor =
    message.tone === 'success'
      ? theme.colors.successSoft
      : message.tone === 'error'
        ? theme.colors.dangerSoft
        : theme.colors.surfaceMuted;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.inlineMessage, { backgroundColor, borderColor: backgroundColor }]}
    >
      <AppText variant="caption" color={toneColor}>
        {message.text}
      </AppText>
    </View>
  );
}

/** Pílula de contagem usada no resumo da biblioteca. */
export function CountPill({ label, value }: { label: string; value: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.countPill, { backgroundColor: theme.colors.surfaceMuted }]}>
      <AppText variant="bodyStrong" align="center">
        {value}
      </AppText>
      <AppText variant="caption" color={theme.colors.textMuted} align="center">
        {label}
      </AppText>
    </View>
  );
}

/** Layouts compartilhados entre as seções (sem dependência de tema). */
export const settingsStyles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  countsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  keyStatus: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  credits: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 4,
  },
});

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 14,
    marginBottom: 14,
  },
  cardHeader: {
    gap: 4,
  },
  cardBody: {
    gap: 12,
  },
  inlineMessage: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  countPill: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 2,
  },
});
