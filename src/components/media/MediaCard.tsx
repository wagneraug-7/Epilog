import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { mediaTypeLabel } from '@/utils/format';
import { statusLabel } from '@/features/library/domain/status';
import type { MediaItemWithProgress } from '@/types/models';

export interface MediaCardProps {
  item: MediaItemWithProgress;
  width: number;
  onPress: () => void;
}

export function MediaCard({ item, width, onPress }: MediaCardProps) {
  const theme = useTheme();
  const isSeries = item.mediaType === 'series';
  const percent =
    isSeries && item.episodeCount > 0
      ? (item.watchedEpisodeCount / item.episodeCount) * 100
      : 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}, ${statusLabel(item.status)}${
        isSeries && item.episodeCount > 0
          ? `, ${item.watchedEpisodeCount} de ${item.episodeCount} episódios assistidos`
          : ''
      }`}
      accessibilityHint="Abre os detalhes do título"
      onPress={onPress}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.82 : 1 }]}
    >
      <Poster posterPath={item.posterPath} title={item.title} width={width} height={width * 1.5} />
      <View style={styles.info}>
        <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
          {item.title}
        </AppText>
        <View style={styles.metaRow}>
          <View style={[styles.dot, { backgroundColor: theme.statusColor(item.status) }]} />
          <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            {item.releaseYear ? `${item.releaseYear} · ` : ''}
            {mediaTypeLabel(item.mediaType)}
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
              {item.watchedEpisodeCount}/{item.episodeCount} episódios
            </AppText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  info: {
    marginTop: 8,
    gap: 3,
  },
  title: {
    lineHeight: 20,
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
    marginTop: 3,
  },
  progressText: {
    fontSize: 11,
    lineHeight: 14,
  },
});
