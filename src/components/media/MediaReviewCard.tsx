import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { formatUserRating } from '@/utils/format';
import type { MediaType } from '@/types/models';

export interface MediaReviewCardProps {
  mediaType: MediaType;
  userRating: number | null;
  notes: string | null;
  episodeAverageRating?: number | null;
  ratedEpisodeCount?: number;
  locked?: boolean;
  onPress: () => void;
}

function pluralizeEpisodes(count: number): string {
  return `${count} ${count === 1 ? 'avaliado' : 'avaliados'}`;
}

export function MediaReviewCard({
  mediaType,
  userRating,
  notes,
  episodeAverageRating = null,
  ratedEpisodeCount = 0,
  locked = false,
  onPress,
}: MediaReviewCardProps) {
  const theme = useTheme();
  const isSeries = mediaType === 'series';
  const hasRating = userRating !== null;
  const showEpisodeAverage = isSeries && episodeAverageRating !== null && ratedEpisodeCount > 0;
  const label = isSeries ? 'Nota da série' : 'Nota do filme';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        locked
          ? `${label} bloqueada. Marque o título como assistido para avaliar.`
          : hasRating
            ? `${label}: ${formatUserRating(userRating)} de 10. Toque para editar.`
            : `${label} não definida. Toque para avaliar.`
      }
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <View style={styles.header}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: locked ? theme.colors.surfaceMuted : theme.colors.starSoft },
          ]}
        >
          <Ionicons
            name={locked ? 'lock-closed' : 'star'}
            size={16}
            color={locked ? theme.colors.textMuted : theme.colors.star}
          />
        </View>

        <View style={styles.ratingBlock}>
          <AppText variant="label" color={theme.colors.textSecondary}>
            {label}
          </AppText>
          <View style={styles.ratingRow}>
            <AppText
              variant="title"
              color={hasRating && !locked ? theme.colors.star : theme.colors.textSecondary}
              numberOfLines={1}
            >
              {locked
                ? 'Bloqueada'
                : hasRating
                  ? `${formatUserRating(userRating)} / 10`
                  : 'Avaliar'}
            </AppText>
            {showEpisodeAverage && !locked ? (
              <View
                style={[styles.averageChip, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={1}>
                  Média ep. {formatUserRating(episodeAverageRating)}
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                  · {pluralizeEpisodes(ratedEpisodeCount)}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
      </View>

      {locked ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          {isSeries
            ? 'Marque a série como assistida para liberar a nota e a resenha.'
            : 'Marque o filme como assistido para liberar a nota e a resenha.'}
        </AppText>
      ) : notes ? (
        <AppText variant="body" color={theme.colors.textSecondary} numberOfLines={3}>
          {notes}
        </AppText>
      ) : (
        <AppText variant="caption" color={theme.colors.textMuted}>
          {isSeries
            ? 'Adicione uma resenha ou anotações gerais sobre a série.'
            : 'Adicione uma resenha ou anotações gerais sobre o filme.'}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingBlock: {
    flex: 1,
    gap: 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  averageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
});
