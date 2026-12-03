import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { formatDate, formatRelativeDate } from '@/utils/date';
import type { RecentWatchEvent } from '@/types/models';

export interface RecentWatchCardProps {
  event: RecentWatchEvent;
  onPress: () => void;
}

export function RecentWatchCard({ event, onPress }: RecentWatchCardProps) {
  const theme = useTheme();
  const isEpisode = event.episodeId !== null;
  const episodeLabel =
    event.seasonNumber !== null && event.episodeNumber !== null
      ? `T${event.seasonNumber} · E${event.episodeNumber}${
          event.episodeName ? ` — ${event.episodeName}` : ''
        }`
      : 'Episódio';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${
        isEpisode ? episodeLabel : 'filme'
      }, assistido em ${formatDate(event.watchedAt)}`}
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
      <Poster posterPath={event.posterPath} title={event.title} width={44} height={64} radius={8} />
      <View style={styles.content}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {event.title}
        </AppText>
        <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={1}>
          {isEpisode ? episodeLabel : 'Filme'}
        </AppText>
        <View style={styles.metaRow}>
          <Ionicons
            name={isEpisode ? 'tv-outline' : 'film-outline'}
            size={13}
            color={theme.colors.accent}
          />
          <AppText variant="caption" color={theme.colors.textMuted}>
            {`Assistido em ${formatDate(event.watchedAt)} · ${formatRelativeDate(
              event.watchedAt
            )}`}
          </AppText>
        </View>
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
