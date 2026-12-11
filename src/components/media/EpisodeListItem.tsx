import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { formatRuntime, formatShortDate, isEpisodeAired } from '@/utils/date';
import { formatUserRating } from '@/utils/format';
import type { Episode } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { EpisodeStill } from '@/components/ui/EpisodeStill';
import { Badge } from '@/components/ui/StatusBadge';
import { ImdbRatingBadge } from './ImdbRatingBadge';

export interface EpisodeListItemProps {
  episode: Episode;
  pending?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onToggleWatched: () => void;
}

export function EpisodeListItem({
  episode,
  pending = false,
  disabled = false,
  onPress,
  onToggleWatched,
}: EpisodeListItemProps) {
  const theme = useTheme();
  const aired = isEpisodeAired(episode);
  const dateLabel = episode.airDate
    ? `${aired ? 'Exibido em' : 'Estreia em'} ${formatShortDate(episode.airDate)}`
    : 'Data de exibição desconhecida';
  const ratingLabel =
    episode.userRating !== null ? formatUserRating(episode.userRating) : null;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: episode.watched ? theme.colors.successSoft : theme.colors.surface,
          borderColor: episode.watched ? theme.colors.success : theme.colors.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir detalhes do episódio ${episode.episodeNumber}${
          episode.name ? `, ${episode.name}` : ''
        }${episode.watched ? ', assistido' : ', não assistido'}`}
        onPress={onPress}
        disabled={disabled}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.78 : 1 }]}
      >
        <EpisodeStill stillPath={episode.stillPath} width={104} radius={8} />

        <View style={styles.text}>
          <AppText
            variant="bodyStrong"
            color={episode.watched ? theme.colors.textSecondary : theme.colors.text}
            numberOfLines={2}
          >
            E{episode.episodeNumber}
            {episode.name ? ` · ${episode.name}` : ''}
          </AppText>

          <View style={styles.metaRow}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              {dateLabel}
            </AppText>
            {episode.runtime ? (
              <>
                <View style={[styles.dot, { backgroundColor: theme.colors.textMuted }]} />
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {formatRuntime(episode.runtime)}
                </AppText>
              </>
            ) : null}
            {!aired ? <Badge label="Futuro" /> : null}
          </View>

          {ratingLabel || episode.notes || episode.imdbRating !== null ? (
            <View style={styles.tags}>
              <ImdbRatingBadge rating={episode.imdbRating} />
              {ratingLabel ? (
                <View style={[styles.tag, { backgroundColor: theme.colors.starSoft }]}>
                  <Ionicons name="star" size={11} color={theme.colors.star} />
                  <AppText variant="label" color={theme.colors.star} style={styles.tagText}>
                    {ratingLabel}/10
                  </AppText>
                </View>
              ) : null}
              {episode.notes ? (
                <View style={[styles.tag, { backgroundColor: theme.colors.surfaceMuted }]}>
                  <Ionicons
                    name="document-text-outline"
                    size={11}
                    color={theme.colors.textSecondary}
                  />
                  <AppText
                    variant="label"
                    color={theme.colors.textSecondary}
                    style={styles.tagText}
                  >
                    Anotação
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          {episode.overview ? (
            <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={2}>
              {episode.overview}
            </AppText>
          ) : null}

          {episode.watched && episode.watchedAt ? (
            <AppText variant="caption" color={theme.colors.textMuted}>
              Visto em {formatShortDate(episode.watchedAt)}
            </AppText>
          ) : null}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: episode.watched, busy: pending }}
        accessibilityLabel={`Episódio ${episode.episodeNumber}${
          episode.name ? `, ${episode.name}` : ''
        }${episode.watched ? ', assistido' : ', não assistido'}`}
        onPress={onToggleWatched}
        disabled={pending || disabled}
        hitSlop={8}
        style={({ pressed }) => [styles.checkboxArea, { opacity: pressed ? 0.65 : 1 }]}
      >
        <View
          style={[
            styles.checkbox,
            {
              backgroundColor: episode.watched ? theme.colors.success : 'transparent',
              borderColor: episode.watched ? theme.colors.success : theme.colors.borderStrong,
            },
          ]}
        >
          {pending ? (
            <ActivityIndicator size="small" color={theme.colors.textMuted} />
          ) : episode.watched ? (
            <Ionicons name="checkmark" size={16} color={theme.colors.background} />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
  },
  text: {
    flex: 1,
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 10,
    letterSpacing: 0.2,
  },
  checkboxArea: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
