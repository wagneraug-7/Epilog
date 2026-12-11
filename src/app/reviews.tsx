import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaWithProgress } from '@/database/repositories/mediaRepository';
import {
  getCommentedEpisodeCounts,
  getCommentedEpisodes,
  type CommentedEpisode,
} from '@/database/repositories/reviewsRepository';
import { setEpisodeWatched, updateEpisode } from '@/database/repositories/seriesRepository';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion, useLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Poster } from '@/components/ui/Poster';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { EpisodeDetailSheet } from '@/components/media/EpisodeDetailSheet';
import type { EpisodeDetailPatch } from '@/components/media/EpisodeDetailSheet';
import {
  buildMovieReviewSummaries,
  buildSeriesReviewSummaries,
  seriesReviewCountLabel,
} from '@/features/library/domain/reviews';
import type {
  MovieReviewSummary,
  SeriesReviewSummary,
} from '@/features/library/domain/reviews';
import { formatUserRating } from '@/utils/format';

type ReviewTab = 'series' | 'movie';

const TYPE_OPTIONS: { label: string; value: ReviewTab }[] = [
  { label: 'Séries', value: 'series' },
  { label: 'Filmes', value: 'movie' },
];

const EMPTY_SERIES: SeriesReviewSummary[] = [];
const EMPTY_MOVIES: MovieReviewSummary[] = [];

type ReviewRow =
  | { kind: 'series'; summary: SeriesReviewSummary }
  | { kind: 'movie'; summary: MovieReviewSummary };

function RatingLine({ rating }: { rating: number | null }) {
  const theme = useTheme();
  if (rating === null) return null;
  return (
    <View style={styles.ratingLine}>
      <Ionicons name="star" size={12} color={theme.colors.star} />
      <AppText variant="label" color={theme.colors.star}>
        {formatUserRating(rating)} / 10
      </AppText>
    </View>
  );
}

function SeriesReviewCard({
  summary,
  onPress,
}: {
  summary: SeriesReviewSummary;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${summary.item.title}. ${seriesReviewCountLabel(summary)}. Toque para abrir as resenhas.`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Poster
        posterPath={summary.item.posterPath}
        title={summary.item.title}
        width={52}
        height={78}
        radius={8}
      />
      <View style={styles.cardContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {summary.item.title}
        </AppText>
        <RatingLine rating={summary.item.userRating} />
        <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
          {seriesReviewCountLabel(summary)}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

function MovieReviewCard({
  summary,
  onPress,
}: {
  summary: MovieReviewSummary;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${summary.item.title}. Resenha escrita. Toque para abrir o filme.`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Poster
        posterPath={summary.item.posterPath}
        title={summary.item.title}
        width={52}
        height={78}
        radius={8}
      />
      <View style={styles.cardContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {summary.item.title}
        </AppText>
        <RatingLine rating={summary.item.userRating} />
        <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={2}>
          {summary.notes}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

function CommentedEpisodeRow({
  entry,
  onPress,
}: {
  entry: CommentedEpisode;
  onPress: () => void;
}) {
  const theme = useTheme();
  const code = `T${String(entry.seasonNumber).padStart(2, '0')}E${String(
    entry.episode.episodeNumber
  ).padStart(2, '0')}`;
  const title = entry.episode.name?.trim() || 'Sem título';
  const notes = entry.episode.notes?.trim() ?? '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${code}, ${title}. Toque para ler e editar a anotação.`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.episodeRow,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <View style={styles.episodeHeader}>
        <View style={styles.episodeCode}>
          <AppText variant="label" color={theme.colors.accent}>
            {code}
          </AppText>
        </View>
        <AppText variant="bodyStrong" numberOfLines={1} style={styles.episodeTitle}>
          {title}
        </AppText>
        <RatingLine rating={entry.episode.userRating} />
      </View>
      <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={2}>
        {notes}
      </AppText>
      <Ionicons
        name="chevron-forward"
        size={16}
        color={theme.colors.textMuted}
        style={styles.episodeChevron}
      />
    </Pressable>
  );
}

export default function ReviewsScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const libraryVersion = useLibraryVersion();
  const [tab, setTab] = useState<ReviewTab>('series');
  const [selectedSeries, setSelectedSeries] = useState<SeriesReviewSummary | null>(null);
  const [seriesEpisodes, setSeriesEpisodes] = useState<CommentedEpisode[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [detailEpisode, setDetailEpisode] = useState<CommentedEpisode | null>(null);

  const { data, loading, error, refresh } = useAsyncData(
    async () => {
      const [items, counts] = await Promise.all([
        listMediaWithProgress(db),
        getCommentedEpisodeCounts(db),
      ]);
      return {
        series: buildSeriesReviewSummaries(items, counts),
        movies: buildMovieReviewSummaries(items),
      };
    },
    [db, libraryVersion]
  );

  const series = data?.series ?? EMPTY_SERIES;
  const movies = data?.movies ?? EMPTY_MOVIES;

  const rows = useMemo<ReviewRow[]>(
    () =>
      tab === 'series'
        ? series.map((summary) => ({ kind: 'series', summary }))
        : movies.map((summary) => ({ kind: 'movie', summary })),
    [movies, series, tab]
  );

  const isInitialLoading = loading && data === null;

  const openSeries = async (summary: SeriesReviewSummary) => {
    setSelectedSeries(summary);
    setSeriesEpisodes([]);
    setSeriesError(null);
    setSeriesLoading(true);
    try {
      setSeriesEpisodes(await getCommentedEpisodes(db, summary.item.id));
    } catch (cause) {
      setSeriesError(toErrorMessage(cause));
    } finally {
      setSeriesLoading(false);
    }
  };

  const reloadSeriesEpisodes = async (summary: SeriesReviewSummary) => {
    try {
      setSeriesEpisodes(await getCommentedEpisodes(db, summary.item.id));
    } catch (cause) {
      setSeriesError(toErrorMessage(cause));
    }
  };

  const saveEpisodeDetails = async (patch: EpisodeDetailPatch) => {
    if (!detailEpisode) return;
    await updateEpisode(db, detailEpisode.episode.id, patch);
    bumpLibraryVersion();
    setDetailEpisode(null);
    if (selectedSeries) await reloadSeriesEpisodes(selectedSeries);
  };

  const toggleEpisodeWatched = async (watchedAt?: string) => {
    if (!detailEpisode) return;
    await setEpisodeWatched(
      db,
      detailEpisode.episode.id,
      !detailEpisode.episode.watched,
      watchedAt
    );
    bumpLibraryVersion();
    setDetailEpisode(null);
    if (selectedSeries) await reloadSeriesEpisodes(selectedSeries);
  };

  const emptyContent =
    tab === 'series'
      ? {
          title: 'Nenhuma resenha de série',
          message:
            'Escreva uma resenha geral da série ou uma anotação em qualquer episódio para vê-la aqui.',
        }
      : {
          title: 'Nenhuma resenha de filme',
          message: 'Escreva uma anotação em um filme para vê-la aqui.',
        };

  return (
    <DetailScreen onBack={() => router.back()} title="Minhas resenhas">
      <FlatList
        data={rows}
        keyExtractor={(row) =>
          row.kind === 'series' ? `series-${row.summary.item.id}` : `movie-${row.summary.item.id}`
        }
        renderItem={({ item }) =>
          item.kind === 'series' ? (
            <SeriesReviewCard summary={item.summary} onPress={() => void openSeries(item.summary)} />
          ) : (
            <MovieReviewCard
              summary={item.summary}
              onPress={() =>
                router.push({
                  pathname: '/movie/[id]',
                  params: { id: String(item.summary.item.id) },
                })
              }
            />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              Suas resenhas e anotações escritas, separadas por tipo. Toque em uma série para
              ler a resenha geral e os episódios comentados.
            </AppText>
            <SegmentedControl
              options={TYPE_OPTIONS}
              value={tab}
              onChange={setTab}
              accessibilityLabel="Alternar entre resenhas de séries e de filmes"
            />
            {data ? (
              <AppText variant="caption" color={theme.colors.textMuted}>
                {rows.length} {rows.length === 1 ? 'resenha' : 'resenhas'}
              </AppText>
            ) : null}
            {error ? <ErrorState message={error} onRetry={refresh} compact /> : null}
            {isInitialLoading ? (
              <View style={styles.skeletons}>
                <Skeleton width="100%" height={98} radius={14} />
                <Skeleton width="100%" height={98} radius={14} />
                <Skeleton width="100%" height={98} radius={14} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isInitialLoading && !error ? (
            <EmptyState
              icon="document-text-outline"
              title={emptyContent.title}
              message={emptyContent.message}
              actionLabel="Ir para a Biblioteca"
              actionIcon="albums-outline"
              onActionPress={() => router.push('/library')}
            />
          ) : undefined
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      />

      <ModalSheet
        visible={selectedSeries !== null}
        title={selectedSeries?.item.title ?? 'Resenhas'}
        onClose={() => setSelectedSeries(null)}
      >
        {selectedSeries ? (
          <>
            {selectedSeries.generalNotes ? (
              <View style={styles.seriesBlock}>
                <AppText variant="subtitle">Resenha geral</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {selectedSeries.generalNotes}
                </AppText>
              </View>
            ) : null}

            <View style={styles.seriesBlock}>
              <AppText variant="subtitle">Episódios comentados</AppText>
              {seriesLoading ? (
                <View style={styles.skeletons}>
                  <Skeleton width="100%" height={84} radius={12} />
                  <Skeleton width="100%" height={84} radius={12} />
                </View>
              ) : seriesError ? (
                <View style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}>
                  <AppText variant="caption" color={theme.colors.danger}>
                    {seriesError}
                  </AppText>
                </View>
              ) : seriesEpisodes.length === 0 ? (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Nenhum episódio comentado nesta série.
                </AppText>
              ) : (
                <View style={styles.episodeList}>
                  {seriesEpisodes.map((entry) => (
                    <CommentedEpisodeRow
                      key={entry.episode.id}
                      entry={entry}
                      onPress={() => setDetailEpisode(entry)}
                    />
                  ))}
                </View>
              )}
            </View>

            <Button
              label="Abrir série na biblioteca"
              icon="arrow-forward"
              variant="secondary"
              size="sm"
              onPress={() => {
                setSelectedSeries(null);
                router.push({
                  pathname: '/series/[id]',
                  params: { id: String(selectedSeries.item.id) },
                });
              }}
            />
          </>
        ) : null}
      </ModalSheet>

      {detailEpisode && selectedSeries ? (
        <EpisodeDetailSheet
          episode={detailEpisode.episode}
          mediaItemId={selectedSeries.item.id}
          seasonNumber={detailEpisode.seasonNumber}
          seriesTitle={selectedSeries.item.title}
          seriesPosterPath={selectedSeries.item.posterPath}
          isManual={selectedSeries.item.isManual}
          onClose={() => setDetailEpisode(null)}
          onToggleWatched={toggleEpisodeWatched}
          onSave={saveEpisodeDetails}
        />
      ) : null}
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    gap: 14,
    marginBottom: 16,
  },
  skeletons: {
    gap: 10,
  },
  separator: {
    height: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  cardContent: {
    flex: 1,
    gap: 4,
  },
  ratingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  seriesBlock: {
    gap: 8,
  },
  episodeList: {
    gap: 10,
  },
  episodeRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  episodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  episodeCode: {
    minWidth: 48,
  },
  episodeTitle: {
    flex: 1,
  },
  episodeChevron: {
    position: 'absolute',
    right: 10,
    bottom: 10,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
});
