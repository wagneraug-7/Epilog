import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { seasonDisplayName } from '@/features/series/domain/seasonLabel';
import type { TmdbSeasonEpisode, TmdbSeasonSummary } from '@/services/tmdb/types';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { PreviewEpisodeCard } from './PreviewEpisodeCard';

export interface PreviewSeasonSectionProps {
  season: TmdbSeasonSummary;
  expanded: boolean;
  loading: boolean;
  error: string | null;
  /** `null` enquanto os episódios ainda não foram carregados. */
  episodes: TmdbSeasonEpisode[] | null;
  /** Notas IMDb da temporada, indexadas pelo número do episódio. */
  imdbRatings?: Record<number, number>;
  onToggle: () => void;
  onRetry: () => void;
}

/**
 * Temporada da prévia de uma série do TMDB.
 *
 * Somente leitura: expande para listar os episódios (sem checkboxes de
 * progresso, já que o título ainda não está na biblioteca). Temporadas sem
 * episódios cadastrados no TMDB também aparecem, com mensagem própria.
 */
export function PreviewSeasonSection({
  season,
  expanded,
  loading,
  error,
  episodes,
  imdbRatings,
  onToggle,
  onRetry,
}: PreviewSeasonSectionProps) {
  const theme = useTheme();
  const isSpecials = season.seasonNumber === 0;
  const label = seasonDisplayName(season);
  const countLabel =
    season.episodeCount === 1
      ? '1 episódio'
      : `${season.episodeCount} episódios`;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: isSpecials ? theme.colors.borderStrong : theme.colors.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          expanded ? `Recolher ${label}` : `Ver episódios de ${label}`
        }
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [styles.header, { opacity: pressed ? 0.75 : 1 }]}
      >
        <View style={styles.headerText}>
          <AppText
            variant="bodyStrong"
            numberOfLines={1}
            color={isSpecials ? theme.colors.accent : undefined}
          >
            {label}
          </AppText>
          <AppText variant="caption" color={theme.colors.textMuted}>
            {season.episodeCount > 0 ? countLabel : 'Sem episódios cadastrados'}
            {isSpecials ? ' · especiais' : ''}
          </AppText>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={theme.colors.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.episodes}>
          {loading ? (
            <View
              style={styles.loading}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`Carregando episódios de ${label}`}
            >
              <Skeleton width="100%" height={76} radius={12} />
              <Skeleton width="100%" height={76} radius={12} />
              <AppText variant="caption" color={theme.colors.textMuted}>
                Carregando episódios…
              </AppText>
            </View>
          ) : error ? (
            <View
              accessibilityRole="alert"
              style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
            >
              <AppText variant="caption" color={theme.colors.danger}>
                {error}
              </AppText>
              <Button
                label="Tentar novamente"
                icon="refresh"
                variant="secondary"
                size="sm"
                onPress={onRetry}
              />
            </View>
          ) : episodes && episodes.length > 0 ? (
            episodes.map((episode) => (
              <PreviewEpisodeCard
                key={`${episode.episodeNumber}-${episode.tmdbId ?? 'sem-id'}`}
                episode={episode}
                imdbRating={imdbRatings?.[episode.episodeNumber]}
              />
            ))
          ) : (
            <AppText variant="caption" color={theme.colors.textMuted}>
              Nenhum episódio cadastrado no TMDB para esta temporada.
            </AppText>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  episodes: {
    gap: 10,
  },
  loading: {
    gap: 8,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
    gap: 10,
    alignItems: 'flex-start',
  },
});
