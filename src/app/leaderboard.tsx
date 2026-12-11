import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { getMovieWatchCounts } from '@/database/repositories/watchHistoryRepository';
import {
  listEpisodeRanking,
  type EpisodeRankingEntry,
} from '@/database/repositories/rankingRepository';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Poster } from '@/components/ui/Poster';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { ShareRankingSheet } from '@/components/share/ShareRankingSheet';
import type { ShareRankingEntry } from '@/components/share/types';
import { statusLabel } from '@/features/library/domain/status';
import { buildLeaderboard } from '@/features/library/domain/leaderboard';
import type { LeaderboardEntry } from '@/features/library/domain/leaderboard';
import { formatUserRating, mediaTypeLabel } from '@/utils/format';
import type { MediaItemWithProgress } from '@/types/models';

type RankingTab = 'series' | 'movie' | 'episodes';

const TYPE_OPTIONS: { label: string; value: RankingTab }[] = [
  { label: 'Séries', value: 'series' },
  { label: 'Filmes', value: 'movie' },
  { label: 'Episódios', value: 'episodes' },
];

const EMPTY_ITEMS: MediaItemWithProgress[] = [];
const EMPTY_EPISODES: EpisodeRankingEntry[] = [];

type RankingRow =
  | { kind: 'media'; entry: LeaderboardEntry }
  | { kind: 'episode'; entry: EpisodeRankingEntry };

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function tabCountLabel(tab: RankingTab, count: number): string {
  switch (tab) {
    case 'series':
      return pluralize(count, 'série avaliada', 'séries avaliadas');
    case 'movie':
      return pluralize(count, 'filme avaliado', 'filmes avaliados');
    case 'episodes':
    default:
      return pluralize(count, 'episódio avaliado', 'episódios avaliados');
  }
}

function tabCategoryLabel(tab: RankingTab): string {
  switch (tab) {
    case 'series':
      return 'Séries';
    case 'movie':
      return 'Filmes';
    case 'episodes':
    default:
      return 'Episódios';
  }
}

function tabPlural(tab: RankingTab): string {
  switch (tab) {
    case 'series':
      return 'séries';
    case 'movie':
      return 'filmes';
    case 'episodes':
    default:
      return 'episódios';
  }
}

function openItem(item: MediaItemWithProgress) {
  router.push(
    item.mediaType === 'movie'
      ? { pathname: '/movie/[id]', params: { id: String(item.id) } }
      : { pathname: '/series/[id]', params: { id: String(item.id) } }
  );
}

function openEpisode(entry: EpisodeRankingEntry) {
  router.push({
    pathname: '/series/[id]/season/[seasonId]',
    params: {
      id: String(entry.mediaItemId),
      seasonId: String(entry.seasonId),
      episodeId: String(entry.episodeId),
    },
  });
}

function RankRow({
  entry,
  watchCount,
  showStatus,
}: {
  entry: LeaderboardEntry;
  watchCount: number;
  showStatus: boolean;
}) {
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
          {showStatus ? (
            <>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: theme.statusColor(entry.item.status) },
                ]}
              />
              <AppText
                variant="caption"
                color={theme.statusColor(entry.item.status)}
                numberOfLines={1}
              >
                {statusLabel(entry.item.status)}
              </AppText>
            </>
          ) : null}
          {entry.item.releaseYear ? (
            <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
              {showStatus ? '· ' : ''}
              {entry.item.releaseYear}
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

function EpisodeRankRow({ entry }: { entry: EpisodeRankingEntry }) {
  const theme = useTheme();
  const isTopThree = entry.rank <= 3;
  const rankColor = isTopThree ? theme.colors.accent : theme.colors.textMuted;
  const code = `T${String(entry.seasonNumber).padStart(2, '0')}E${String(
    entry.episodeNumber
  ).padStart(2, '0')}`;
  const episodeTitle = entry.episodeName?.trim() || 'Sem título';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.rank}º lugar: ${code}, ${episodeTitle}, série ${
        entry.seriesTitle
      }, nota ${formatUserRating(entry.rating)} de 10. Toque para abrir o episódio.`}
      onPress={() => openEpisode(entry)}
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
        posterPath={entry.posterPath}
        title={entry.seriesTitle}
        width={46}
        height={69}
        radius={8}
      />

      <View style={styles.rankContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {code} · {episodeTitle}
        </AppText>
        <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
          {entry.seriesTitle}
        </AppText>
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
  const [tab, setTab] = useState<RankingTab>('series');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useAsyncData(
    async () => {
      const [items, movieWatchCounts, episodeRanking] = await Promise.all([
        listMediaWithProgress(db),
        getMovieWatchCounts(db),
        listEpisodeRanking(db),
      ]);
      return { items, movieWatchCounts, episodeRanking };
    },
    [db]
  );

  const items = data?.items ?? EMPTY_ITEMS;
  const movieWatchCounts = data?.movieWatchCounts;
  const episodeRanking = data?.episodeRanking ?? EMPTY_EPISODES;

  const entries = useMemo(
    () => (tab === 'episodes' ? [] : buildLeaderboard(items, tab)),
    [items, tab]
  );

  const rows = useMemo<RankingRow[]>(() => {
    if (tab === 'episodes') {
      return episodeRanking.map((entry) => ({ kind: 'episode', entry }));
    }
    return entries.map((entry) => ({ kind: 'media', entry }));
  }, [entries, episodeRanking, tab]);

  const shareEntries = useMemo<ShareRankingEntry[]>(() => {
    if (tab === 'episodes') {
      return episodeRanking.map((entry) => {
        const code = `T${String(entry.seasonNumber).padStart(2, '0')}E${String(
          entry.episodeNumber
        ).padStart(2, '0')}`;
        return {
          rank: entry.rank,
          title: `${code} · ${entry.episodeName?.trim() || 'Sem título'}`,
          subtitle: entry.seriesTitle,
          rating: entry.rating,
          posterPath: entry.posterPath,
        };
      });
    }
    return entries.map((entry) => ({
      rank: entry.rank,
      title: entry.item.title,
      subtitle: [mediaTypeLabel(entry.item.mediaType), entry.item.releaseYear]
        .filter((value) => value !== null && value !== undefined && value !== '')
        .join(' · '),
      rating: entry.rating,
      posterPath: entry.item.posterPath,
    }));
  }, [entries, episodeRanking, tab]);

  const openShare = () => {
    if (shareEntries.length < 3) {
      setShareHint(
        `Avalie pelo menos 3 ${tabPlural(tab)} para compartilhar seu ranking.`
      );
      return;
    }
    setShareHint(null);
    setShareOpen(true);
  };

  const changeTab = (value: RankingTab) => {
    setTab(value);
    setShareHint(null);
  };

  const refreshControl = useRefreshControl(refreshing, refresh);
  const isInitialLoading = loading && data === null;

  const emptyContent =
    tab === 'series'
      ? {
          title: 'Nenhuma série avaliada',
          message:
            'Dê uma nota de 0,1 a 10,0 às suas séries para montar um ranking pessoal.',
        }
      : tab === 'movie'
        ? {
            title: 'Nenhum filme avaliado',
            message:
              'Dê uma nota de 0,1 a 10,0 aos seus filmes para montar um ranking pessoal.',
          }
        : {
            title: 'Nenhum episódio avaliado',
            message:
              'Dê uma nota de 0,1 a 10,0 aos episódios de uma série para montar este ranking.',
          };

  return (
    <DetailScreen
      onBack={() => router.back()}
      title="Ranking"
      headerRight={
        <Button
          label="Compartilhar"
          icon="share-social-outline"
          variant="ghost"
          size="sm"
          onPress={openShare}
          disabled={isInitialLoading}
        />
      }
    >
      <FlatList
        data={rows}
        keyExtractor={(row) =>
          row.kind === 'media'
            ? `${row.entry.item.mediaType}-${row.entry.item.id}`
            : `episode-${row.entry.episodeId}`
        }
        renderItem={({ item }) =>
          item.kind === 'episode' ? (
            <EpisodeRankRow entry={item.entry} />
          ) : (
            <RankRow
              entry={item.entry}
              watchCount={
                item.entry.item.mediaType === 'movie'
                  ? movieWatchCounts?.get(item.entry.item.id) ?? 0
                  : 0
              }
              showStatus={item.entry.item.mediaType === 'series'}
            />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.intro}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                Séries, filmes e episódios têm rankings separados. Nos episódios, o desempate
                usa a nota da série e a primeira data em que você assistiu.
              </AppText>
              <SegmentedControl
                options={TYPE_OPTIONS}
                value={tab}
                onChange={changeTab}
                accessibilityLabel="Alternar entre ranking de séries, filmes e episódios"
              />
              {data ? (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {tabCountLabel(tab, rows.length)}
                </AppText>
              ) : null}
              {shareHint ? (
                <View
                  accessibilityRole="alert"
                  style={[styles.hintBox, { backgroundColor: theme.colors.warningSoft }]}
                >
                  <AppText variant="caption" color={theme.colors.warning}>
                    {shareHint}
                  </AppText>
                </View>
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
              title={emptyContent.title}
              message={emptyContent.message}
              actionLabel="Ir para a Biblioteca"
              actionIcon="albums-outline"
              onActionPress={() => router.push('/library')}
            />
          ) : undefined
        }
        ListFooterComponent={
          rows.length > 0 ? (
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

      {shareOpen ? (
        <ShareRankingSheet
          categoryLabel={tabCategoryLabel(tab)}
          entries={shareEntries}
          onClose={() => setShareOpen(false)}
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
    gap: 16,
    marginBottom: 14,
  },
  intro: {
    gap: 12,
  },
  hintBox: {
    borderRadius: 12,
    padding: 12,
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
