import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import type { TmdbSeasonEpisode } from '@/services/tmdb/types';
import { formatRuntime, formatShortDate, isEpisodeAired } from '@/utils/date';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/StatusBadge';
import { EpisodeStill } from '@/components/ui/EpisodeStill';
import { ImdbRatingBadge } from './ImdbRatingBadge';

/** Limite de caracteres para exibir o botão "Ler mais" na sinopse. */
const OVERVIEW_LIMIT = 170;

export interface PreviewEpisodeCardProps {
  episode: TmdbSeasonEpisode;
  /** Nota IMDb do episódio, quando disponível. */
  imdbRating?: number | null;
}

/**
 * Episódio de uma temporada do TMDB em modo somente leitura.
 *
 * Usado na prévia de séries que ainda não estão na biblioteca: mostra número,
 * still 16:9, título, data, duração e sinopse expansível, sem checkboxes de
 * progresso.
 */
export function PreviewEpisodeCard({ episode, imdbRating }: PreviewEpisodeCardProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  const aired = isEpisodeAired(episode);
  const title = episode.name?.trim() || `Episódio ${episode.episodeNumber}`;
  const overview = episode.overview?.trim() ?? '';
  const canExpand = overview.length > OVERVIEW_LIMIT;

  const meta = [
    episode.airDate
      ? `${aired ? 'Exibido em' : 'Estreia em'} ${formatShortDate(episode.airDate)}`
      : null,
    episode.runtime ? formatRuntime(episode.runtime) : null,
  ]
    .filter((value): value is string => Boolean(value))
    .join(' · ');

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
      ]}
    >
      {episode.stillPath ? (
        <EpisodeStill stillPath={episode.stillPath} width="100%" radius={0} style={styles.still} />
      ) : null}

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Badge
            label={`E${episode.episodeNumber}`}
            color={theme.colors.accent}
            backgroundColor={theme.colors.accentSoft}
          />
          <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
            {title}
          </AppText>
          <ImdbRatingBadge rating={imdbRating} />
        </View>

        {meta ? (
          <AppText variant="caption" color={theme.colors.textMuted}>
            {meta}
          </AppText>
        ) : null}

        {overview ? (
          <>
            <AppText
              variant="caption"
              color={theme.colors.textSecondary}
              numberOfLines={expanded ? undefined : 3}
            >
              {overview}
            </AppText>
            {canExpand ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={expanded ? 'Mostrar menos sinopse' : 'Mostrar sinopse completa'}
                onPress={() => setExpanded((value) => !value)}
                hitSlop={8}
                style={styles.more}
              >
                <AppText variant="label" color={theme.colors.accent}>
                  {expanded ? 'Ler menos' : 'Ler mais'}
                </AppText>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  still: {
    borderWidth: 0,
  },
  body: {
    padding: 12,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flex: 1,
  },
  more: {
    alignSelf: 'flex-start',
  },
});
