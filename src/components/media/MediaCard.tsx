import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { formatUserRating, mediaTypeLabel } from '@/utils/format';
import { statusLabel } from '@/features/library/domain/status';
import { rewatchBadgeLabel } from '@/features/series/domain/rewatch';
import type { MediaItemWithProgress } from '@/types/models';

export interface MediaCardProps {
  item: MediaItemWithProgress;
  width: number;
  onPress: () => void;
  showRating?: boolean;
}

export function MediaCard({ item, width, onPress, showRating = false }: MediaCardProps) {
  const theme = useTheme();
  const isSeries = item.mediaType === 'series';
  const rewatchLabel = isSeries ? rewatchBadgeLabel(item.status, item.rewatchCount) : null;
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
      <View style={styles.posterWrapper}>
        <Poster posterPath={item.posterPath} title={item.title} width={width} height={width * 1.5} />
        {showRating && item.userRating !== null ? (
          <View
            style={[
              styles.ratingBadge,
              {
                backgroundColor: theme.colors.surfaceElevated,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons name="star" size={10} color={theme.colors.star} />
            <AppText variant="caption" color={theme.colors.star} style={styles.ratingText}>
              {formatUserRating(item.userRating)}
            </AppText>
          </View>
        ) : null}
        {rewatchLabel ? (
          <View
            style={[
              styles.rewatchBadge,
              {
                backgroundColor: theme.colors.surfaceElevated,
                borderColor: theme.statusColor('REWATCHING'),
              },
            ]}
          >
            <Ionicons name="repeat" size={10} color={theme.statusColor('REWATCHING')} />
            <AppText
              variant="caption"
              color={theme.statusColor('REWATCHING')}
              style={styles.ratingText}
              numberOfLines={1}
            >
              {rewatchLabel}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={styles.info}>
        <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
          {item.title}
        </AppText>
        <View style={styles.metaRow}>
          <View style={[styles.dot, { backgroundColor: theme.statusColor(item.status) }]} />
          <AppText
            variant="caption"
            color={theme.colors.textMuted}
            numberOfLines={1}
            style={styles.metaText}
          >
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
  posterWrapper: {
    position: 'relative',
  },
  ratingBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  ratingText: {
    fontSize: 10,
    lineHeight: 12,
  },
  rewatchBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 3,
    maxWidth: '90%',
  },
  info: {
    marginTop: 10,
    gap: 4,
  },
  title: {
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flexShrink: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  progress: {
    gap: 5,
    marginTop: 4,
  },
  progressText: {
    fontSize: 11,
    lineHeight: 14,
  },
});
