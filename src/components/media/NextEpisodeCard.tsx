import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { formatShortDate, plural, todayIsoDate } from '@/utils/date';
import type { NextEpisodeInfo } from '@/types/models';

export interface NextEpisodeCardProps {
  item: NextEpisodeInfo;
  onPress: () => void;
}

export function NextEpisodeCard({ item, onPress }: NextEpisodeCardProps) {
  const theme = useTheme();
  const percent =
    item.totalEpisodes > 0 ? (item.watchedEpisodes / item.totalEpisodes) * 100 : 0;
  const isFuture = item.airDate ? item.airDate.slice(0, 10) > todayIsoDate() : false;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, próximo episódio ${item.seasonNumber}x${item.episodeNumber}${item.episodeName ? `, ${item.episodeName}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Poster posterPath={item.posterPath} title={item.title} width={52} height={76} radius={9} />
      <View style={styles.content}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {item.title}
        </AppText>
        <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={1}>
          {`T${item.seasonNumber} · E${item.episodeNumber}`}
          {item.episodeName ? ` — ${item.episodeName}` : ''}
        </AppText>
        <View style={styles.metaRow}>
          <Ionicons
            name={isFuture ? 'time-outline' : 'play-circle-outline'}
            size={13}
            color={theme.colors.accent}
          />
          <AppText variant="caption" color={theme.colors.textMuted}>
            {isFuture
              ? `Estreia em ${formatShortDate(item.airDate)}`
              : `Já exibido · ${plural(item.watchedEpisodes, 'episódio visto', 'episódios vistos')}`}
          </AppText>
        </View>
        <ProgressBar
          value={percent}
          height={4}
          accessibilityLabel={`Progresso de ${item.title}`}
        />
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
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  content: {
    flex: 1,
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
});
