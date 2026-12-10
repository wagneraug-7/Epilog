import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { mediaTypeLabel } from '@/utils/format';
import type { HeroRecommendation } from '@/features/library/domain/recommendations';

export interface HeroRecommendationCardProps {
  recommendation: HeroRecommendation;
  onPress: () => void;
}

export function HeroRecommendationCard({
  recommendation,
  onPress,
}: HeroRecommendationCardProps) {
  const theme = useTheme();
  const { item, reason, actionLabel } = recommendation;
  const isSeries = item.mediaType === 'series';
  const progress =
    isSeries && item.episodeCount > 0
      ? (item.watchedEpisodeCount / item.episodeCount) * 100
      : 0;

  const metadata = [
    item.releaseYear ? String(item.releaseYear) : null,
    mediaTypeLabel(item.mediaType),
    isSeries && item.episodeCount > 0
      ? `${item.watchedEpisodeCount}/${item.episodeCount} episódios`
      : (item.genres[0] ?? null),
  ]
    .filter(Boolean)
    .join(' · ');

  const actionIcon = actionLabel === 'Continuar' ? 'play' : 'arrow-forward';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sugestão para hoje: ${item.title}. ${reason}.`}
      accessibilityHint={`Abre ${item.title}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <Poster
        posterPath={item.posterPath}
        title={item.title}
        width={96}
        height={144}
        radius={12}
        size="w342"
      />

      <View style={styles.content}>
        <View style={[styles.reasonBadge, { backgroundColor: theme.colors.accentSoft }]}>
          <Ionicons name="sparkles" size={12} color={theme.colors.accent} />
          <AppText
            variant="overline"
            color={theme.colors.accent}
            numberOfLines={2}
            style={styles.reasonText}
          >
            {reason}
          </AppText>
        </View>

        <AppText variant="title" numberOfLines={2}>
          {item.title}
        </AppText>

        <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
          {metadata}
        </AppText>

        {isSeries && item.episodeCount > 0 ? (
          <ProgressBar
            value={progress}
            height={4}
            color={theme.colors.accent}
            accessibilityLabel={`Progresso de ${item.title}`}
          />
        ) : null}

        <View style={[styles.action, { backgroundColor: theme.colors.accent }]}>
          <Ionicons name={actionIcon} size={13} color={theme.colors.accentText} />
          <AppText variant="label" color={theme.colors.accentText}>
            {actionLabel}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 14,
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
  },
  content: {
    flex: 1,
    gap: 8,
    paddingVertical: 2,
  },
  reasonBadge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reasonText: {
    flexShrink: 1,
  },
  action: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 2,
  },
});
