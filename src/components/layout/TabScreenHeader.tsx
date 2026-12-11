import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';

/** Respiro extra entre a safe area e o título das abas principais. */
export const TAB_HEADER_TOP_GAP = 18;

export interface TabScreenHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  eyebrow?: string;
}

/**
 * Cabeçalho compartilhado das 4 abas principais.
 *
 * Aplica sempre `safeArea.top + 18` de recuo, garantindo que o título não fique
 * colado na câmera frontal ou na borda superior. A estrutura fixa (eyebrow +
 * título `display` + subtítulo) mantém altura, fonte e linha de base idênticas
 * entre Início, Biblioteca, Busca e Configurações. Ações à direita ficam
 * centralizadas verticalmente em relação ao bloco de texto.
 */
export function TabScreenHeader({
  title,
  subtitle,
  right,
  eyebrow,
}: TabScreenHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + TAB_HEADER_TOP_GAP,
          marginBottom: theme.spacing.xl,
        },
      ]}
    >
      <View style={styles.row}>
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
            <AppText
              variant="caption"
              color={theme.colors.textMuted}
              style={styles.subtitle}
              numberOfLines={2}
            >
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
    gap: 6,
  },
});
