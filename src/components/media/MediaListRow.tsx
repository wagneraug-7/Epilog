import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { mediaTypeLabel } from '@/utils/format';
import { statusLabel } from '@/features/library/domain/status';
import type { MediaItemWithProgress } from '@/types/models';

export interface MediaListRowProps {
  item: MediaItemWithProgress;
  onPress: () => void;
  progressLabel?: string;
}

export function MediaListRow({ item, onPress, progressLabel }: MediaListRowProps) {
  const theme = useTheme();
  const isSeries = item.mediaType === 'series';
  const percent =
    isSeries && item.episodeCount > 0 ? (item.watchedEpisodeCount / item.episodeCount) * 100 : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}, ${statusLabel(item.status)}`}
      accessibilityHint="Abre os detalhes do título"
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Poster posterPath={item.posterPath} title={item.title} width={54} height={80} radius={8} />
      <View style={styles.content}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {item.title}
        </AppText>
        <View style={styles.metaRow}>
          <View style={[styles.dot, { backgroundColor: theme.statusColor(item.status) }]} />
          <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            {[item.releaseYear ? String(item.releaseYear) : null, mediaTypeLabel(item.mediaType), statusLabel(item.status)]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
        {isSeries && item.episodeCount > 0 ? (
          <View style={styles.progress}>
            <ProgressBar
              value={percent}
              height={4}
              color={theme.statusColor(item.status)}
              accessibilityLabel={`Progresso de ${item.title}`}
            />
            <AppText variant="caption" color={theme.colors.textMuted} style={styles.progressText}>
              {progressLabel ?? `${item.watchedEpisodeCount} de ${item.episodeCount} episódios`}
            </AppText>
          </View>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  progress: {
    gap: 4,
    marginTop: 2,
  },
  progressText: {
    fontSize: 11,
    lineHeight: 14,
  },
});
