import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { getMovieWatchCounts } from '@/database/repositories/watchHistoryRepository';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Poster } from '@/components/ui/Poster';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { statusLabel } from '@/features/library/domain/status';
import { buildLeaderboard } from '@/features/library/domain/leaderboard';
import type { LeaderboardEntry } from '@/features/library/domain/leaderboard';
import { formatUserRating } from '@/utils/format';
import type { MediaItemWithProgress, MediaType } from '@/types/models';

const TYPE_OPTIONS: { label: string; value: MediaType }[] = [
  { label: 'Séries', value: 'series' },
  { label: 'Filmes', value: 'movie' },
];

const EMPTY_ITEMS: MediaItemWithProgress[] = [];

function pluralizeTitles(count: number): string {
  return `${count} ${count === 1 ? 'título avaliado' : 'títulos avaliados'}`;
}

function openItem(item: MediaItemWithProgress) {
  router.push(
    item.mediaType === 'movie'
      ? { pathname: '/movie/[id]', params: { id: String(item.id) } }
      : { pathname: '/series/[id]', params: { id: String(item.id) } }
  );
}

function RankRow({ entry, watchCount }: { entry: LeaderboardEntry; watchCount: number }) {
  const theme = useTheme();
  const isTopThree = entry.rank <= 3;
  const rankColor = isTopThree ? theme.colors.accent : theme.colors.textMuted;
  const isSeries = entry.item.mediaType === 'series';
  const showEpisodeAverage = isSeries && entry.episodeAverageRating !== null;
  const showWatchCount = !isSeries && watchCount > 1;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.rank}º lugar: ${entry.item.title}, nota ${formatUserRating(
        entry.rating
      )} de 10. Toque para abrir.`}
      onPress={() => openItem(entry.item)}
      style={({ pressed }) => [
        styles.rankRow,
        {
          backgroundColor: theme.colors.surface,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.rankBadge,
          isTopThree && { backgroundColor: theme.colors.accentSoft },
        ]}
      >
        <AppText variant="label" color={rankColor}>
          #{entry.rank}
        </AppText>
      </View>

      <Poster
        posterPath={entry.item.posterPath}
        title={entry.item.title}
        width={46}
        height={69}
        radius={8}
      />

      <View style={styles.rankContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {entry.item.title}
        </AppText>
        <View style={styles.rankMeta}>
          <View
            style={[styles.statusDot, { backgroundColor: theme.statusColor(entry.item.status) }]}
          />
          <AppText
            variant="caption"
            color={theme.statusColor(entry.item.status)}
            numberOfLines={1}
          >
            {statusLabel(entry.item.status)}
          </AppText>
          {entry.item.releaseYear ? (
            <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
              · {entry.item.releaseYear}
            </AppText>
          ) : null}
        </View>
        {showEpisodeAverage ? (
          <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            Média ep.: {formatUserRating(entry.episodeAverageRating)}
          </AppText>
        ) : null}
        {showWatchCount ? (
          <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            {watchCount} visualizações
          </AppText>
        ) : null}
      </View>

      <View style={styles.rankRating}>
        <Ionicons name="star" size={12} color={theme.colors.star} />
        <AppText variant="bodyStrong" color={theme.colors.star} numberOfLines={1}>
          {formatUserRating(entry.rating)} / 10
        </AppText>
      </View>
    </Pressable>
  );
}

export default function LeaderboardScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const [mediaType, setMediaType] = useState<MediaType>('series');

  const { data, loading, refreshing, error, refresh } = useAsyncData(
    async () => {
      const [items, movieWatchCounts] = await Promise.all([
        listMediaWithProgress(db),
        getMovieWatchCounts(db),
      ]);
      return { items, movieWatchCounts };
    },
    [db]
  );

  const items = data?.items ?? EMPTY_ITEMS;
  const movieWatchCounts = data?.movieWatchCounts;
  const entries = useMemo(
    () => buildLeaderboard(items, mediaType),
    [items, mediaType]
  );
  const refreshControl = useRefreshControl(refreshing, refresh);
  const isInitialLoading = loading && data === null;

  const emptyTitle =
    mediaType === 'series' ? 'Nenhuma série avaliada' : 'Nenhum filme avaliado';
  const emptyMessage =
    mediaType === 'series'
      ? 'Dê uma nota de 0,1 a 10,0 às suas séries para montar um ranking pessoal.'
      : 'Dê uma nota de 0,1 a 10,0 aos seus filmes para montar um ranking pessoal.';

  return (
    <DetailScreen onBack={() => router.back()} title="Ranking">
      <FlatList
        data={entries}
        keyExtractor={(entry) => `${entry.item.mediaType}-${entry.item.id}`}
        renderItem={({ item }) => (
          <RankRow
            entry={item}
            watchCount={
              item.item.mediaType === 'movie'
                ? movieWatchCounts?.get(item.item.id) ?? 0
                : 0
            }
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.intro}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                Séries e filmes têm rankings separados. A ordem usa a nota geral e, nas
                séries, a média dos episódios como desempate.
              </AppText>
              <SegmentedControl
                options={TYPE_OPTIONS}
                value={mediaType}
                onChange={setMediaType}
                accessibilityLabel="Alternar entre ranking de séries e de filmes"
              />
              {data ? (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {pluralizeTitles(entries.length)}
                </AppText>
              ) : null}
            </View>

            {error ? <ErrorState message={error} onRetry={refresh} compact /> : null}

            {isInitialLoading ? (
              <View style={styles.skeletons}>
                <Skeleton width="100%" height={86} radius={14} />
                <Skeleton width="100%" height={86} radius={14} />
                <Skeleton width="100%" height={86} radius={14} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !isInitialLoading && !error ? (
            <EmptyState
              icon="trophy-outline"
              title={emptyTitle}
              message={emptyMessage}
              actionLabel="Ir para a Biblioteca"
              actionIcon="albums-outline"
              onActionPress={() => router.push('/library')}
            />
          ) : undefined
        }
        ListFooterComponent={
          entries.length > 0 ? (
            <View style={styles.footer}>
              <Button
                label="Voltar à Biblioteca"
                icon="albums-outline"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/library')}
              />
            </View>
          ) : undefined
        }
        contentContainerStyle={styles.content}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    gap: 16,
    marginBottom: 14,
  },
  intro: {
    gap: 12,
  },
  skeletons: {
    gap: 10,
  },
  separator: {
    height: 8,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    padding: 10,
  },
  rankBadge: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingVertical: 5,
  },
  rankContent: {
    flex: 1,
    gap: 3,
  },
  rankMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  rankRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 2,
  },
  footer: {
    marginTop: 18,
  },
});
