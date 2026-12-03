import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import {
  clearImageCache,
  getImageCacheStats,
  type ImageCacheStats,
} from '@/services/images/imageCache';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { formatBytes } from '@/utils/bytes';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  InlineMessageView,
  SettingsCard,
  settingsStyles,
  type InlineMessage,
} from '@/components/settings/SettingsCard';

/**
 * Seção de armazenamento: mostra o tamanho do cache de imagens e permite
 * limpá-lo com confirmação. O histórico da biblioteca não é afetado.
 */
export function StorageSettingsSection() {
  const theme = useTheme();

  const [stats, setStats] = useState<ImageCacheStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState<InlineMessage | null>(null);

  // Recarrega ao ganhar foco para refletir imagens baixadas em outras telas.
  const loadStats = useCallback(() => {
    let active = true;
    getImageCacheStats()
      .then((value) => {
        if (active) setStats(value);
      })
      .catch(() => {
        if (active) setStats({ fileCount: 0, totalBytes: 0 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(loadStats);

  const clearCache = async () => {
    setClearing(true);
    setMessage(null);
    try {
      const previousCount = stats?.fileCount ?? 0;
      await clearImageCache();
      const next = await getImageCacheStats();
      setStats(next);
      setMessage({
        tone: 'success',
        text:
          previousCount > 0
            ? 'Cache de imagens limpo. As imagens serão baixadas novamente quando necessário.'
            : 'O cache de imagens já estava vazio.',
      });
    } catch (error) {
      setMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setClearing(false);
      setConfirmOpen(false);
    }
  };

  const fileCount = stats?.fileCount ?? 0;
  const totalBytes = stats?.totalBytes ?? 0;

  return (
    <>
      <SettingsCard
        title="Armazenamento"
        description="Capas e imagens de episódios ficam em cache no aparelho para abrir mais rápido e funcionar offline."
      >
        <View style={settingsStyles.statRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Imagens em cache
          </AppText>
          <AppText variant="bodyStrong">
            {loading
              ? 'Calculando…'
              : `${fileCount} ${fileCount === 1 ? 'imagem' : 'imagens'}`}
          </AppText>
        </View>
        <View style={settingsStyles.statRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Espaço ocupado
          </AppText>
          <AppText variant="bodyStrong">{loading ? '—' : formatBytes(totalBytes)}</AppText>
        </View>

        <View style={settingsStyles.actions}>
          <Button
            label="Limpar cache de imagens"
            icon="trash-outline"
            variant="secondary"
            size="sm"
            onPress={() => setConfirmOpen(true)}
            loading={clearing}
            disabled={loading || clearing || fileCount === 0}
          />
        </View>
        <InlineMessageView message={message} />
        <AppText variant="caption" color={theme.colors.textMuted}>
          As imagens são baixadas novamente quando você abrir cada título. Seu histórico de filmes
          e episódios não é afetado.
        </AppText>
      </SettingsCard>

      <ConfirmDialog
        visible={confirmOpen}
        title="Limpar cache de imagens?"
        message={`${fileCount} ${
          fileCount === 1 ? 'imagem será removida' : 'imagens serão removidas'
        } do aparelho. Elas serão baixadas novamente quando você abrir cada título. Seu histórico não é afetado.`}
        confirmLabel="Limpar"
        destructive
        loading={clearing}
        onConfirm={clearCache}
        onCancel={() => {
          if (!clearing) setConfirmOpen(false);
        }}
      />
    </>
  );
}
