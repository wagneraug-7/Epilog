import React, { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  getLibraryCounts,
  listMediaWithProgress,
} from '@/database/repositories/mediaRepository';
import { getLibraryStats } from '@/database/repositories/statsRepository';
import { LIBRARY_TABS } from '@/features/library/domain/status';
import type { LibraryTabKey } from '@/features/library/domain/status';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Chip';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { RowSkeleton } from '@/components/ui/Skeleton';
import { MediaListRow } from '@/components/media/MediaListRow';
import { StatsOverviewCard } from '@/components/media/StatsOverviewCard';
import type { LibraryStatus, MediaFilter } from '@/types/models';

function isTabKey(value: string | undefined): value is LibraryTabKey {
  return Boolean(value) && LIBRARY_TABS.some((tab) => tab.key === value);
}

function filterForTab(tab: LibraryTabKey): MediaFilter {
  const base: MediaFilter = { sort: 'title' };
  switch (tab) {
    case 'movies':
      return { ...base, mediaTypes: ['movie'] };
    case 'series':
      return { ...base, mediaTypes: ['series'] };
    case 'watching':
      return { ...base, statuses: ['WATCHING'] };
    case 'planned':
      return { ...base, statuses: ['PLANNED'] };
    case 'completed':
      return { ...base, statuses: ['COMPLETED'] };
    case 'paused':
      return { ...base, statuses: ['PAUSED'] };
    case 'dropped':
      return { ...base, statuses: ['DROPPED'] };
    case 'all':
    default:
      return base;
  }
}

function countForTab(
  tab: LibraryTabKey,
  counts: { total: number; movies: number; series: number; byStatus: Record<LibraryStatus, number> } | null
): number | undefined {
  if (!counts) return undefined;
  switch (tab) {
    case 'all':
      return counts.total;
    case 'movies':
      return counts.movies;
    case 'series':
      return counts.series;
    case 'watching':
      return counts.byStatus.WATCHING;
    case 'planned':
      return counts.byStatus.PLANNED;
    case 'completed':
      return counts.byStatus.COMPLETED;
    case 'paused':
      return counts.byStatus.PAUSED;
    case 'dropped':
      return counts.byStatus.DROPPED;
    default:
      return undefined;
  }
}

export default function LibraryScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const params = useLocalSearchParams<{ filter?: string }>();
  const [tab, setTab] = useState<LibraryTabKey>('all');
  const [search, setSearch] = useState('');
  const [lastFilterParam, setLastFilterParam] = useState(params.filter);

  // Ajusta o filtro quando a navegação chega com um parâmetro novo (?filter=...).
  if (params.filter !== lastFilterParam) {
    setLastFilterParam(params.filter);
    if (isTabKey(params.filter)) setTab(params.filter);
  }

  const { data, loading, error, refresh } = useAsyncData(
    async () => {
      const [items, counts, stats] = await Promise.all([
        listMediaWithProgress(db, { ...filterForTab(tab), search }),
        getLibraryCounts(db),
        getLibraryStats(db),
      ]);
      return { items, counts, stats };
    },
    [db, tab, search]
  );

  const isInitialLoading = loading && data === null;
  const trimmedSearch = search.trim();
  const isLibraryEmpty = data?.counts.total === 0;
  const isSearchEmpty =
    !isLibraryEmpty && data !== null && data.items.length === 0 && trimmedSearch.length > 0;
  const isFilterEmpty = !isLibraryEmpty && !isSearchEmpty && data !== null && data.items.length === 0;
  const activeTabLabel = LIBRARY_TABS.find((option) => option.key === tab)?.label ?? 'Todos';
  const refreshControl = useRefreshControl(loading && data !== null, refresh);

  const openItem = (id: number, mediaType: 'movie' | 'series') => {
    router.push(
      mediaType === 'movie'
        ? { pathname: '/movie/[id]', params: { id: String(id) } }
        : { pathname: '/series/[id]', params: { id: String(id) } }
    );
  };

  return (
    <Screen scroll={false} padded={false}>
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(item) => String(item.id)}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader
              eyebrow="Sua coleção"
              title="Biblioteca"
              subtitle={
                data
                  ? `${data.counts.total} ${data.counts.total === 1 ? 'título' : 'títulos'} ${
                      data.counts.total === 1 ? 'salvo' : 'salvos'
                    } neste dispositivo`
                  : 'Todos os seus filmes e séries'
              }
              right={
                <IconButton
                  icon="add"
                  accessibilityLabel="Cadastrar título manualmente"
                  onPress={() => router.push('/add')}
                  variant="surface"
                />
              }
            />

            <Input
              placeholder="Buscar por título ou título original"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Buscar na biblioteca"
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {LIBRARY_TABS.map((option) => {
                const count = countForTab(option.key, data?.counts ?? null);
                return (
                  <Chip
                    key={option.key}
                    label={option.label}
                    selected={tab === option.key}
                    count={count}
                    onPress={() => setTab(option.key)}
                    accessibilityLabel={`Filtrar por ${option.label}${
                      count !== undefined
                        ? `, ${count} ${count === 1 ? 'título' : 'títulos'}`
                        : ''
                    }`}
                  />
                );
              })}
            </ScrollView>

            {data && data.stats.totalTitles > 0 ? (
              <StatsOverviewCard stats={data.stats} />
            ) : null}

            {error ? (
              <View style={styles.errorWrapper}>
                <ErrorState message={error} onRetry={refresh} compact />
              </View>
            ) : null}

            {isInitialLoading ? (
              <View
                style={styles.skeletons}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Carregando a biblioteca"
              >
                <RowSkeleton />
                <RowSkeleton />
                <RowSkeleton />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          isInitialLoading ? undefined : isLibraryEmpty ? (
            <EmptyState
              icon="albums-outline"
              title="Nenhum título por enquanto"
              message="Pesquise no TMDB ou cadastre um filme ou série manualmente para começar sua coleção."
              actionLabel="Pesquisar no TMDB"
              actionIcon="search"
              onActionPress={() => router.push('/search')}
              secondaryActionLabel="Cadastrar manualmente"
              secondaryActionIcon="create-outline"
              onSecondaryActionPress={() => router.push('/add')}
            />
          ) : isSearchEmpty ? (
            <EmptyState
              icon="search-outline"
              title="Nenhum título encontrado"
              message={`Nenhum título da sua biblioteca corresponde a “${trimmedSearch}”.`}
              actionLabel="Limpar busca"
              actionIcon="close-circle-outline"
              onActionPress={() => setSearch('')}
              secondaryActionLabel="Pesquisar no TMDB"
              secondaryActionIcon="search"
              onSecondaryActionPress={() => router.push('/search')}
            />
          ) : isFilterEmpty ? (
            <EmptyState
              icon="funnel-outline"
              title={`Nada em “${activeTabLabel}”`}
              message="Você ainda não tem títulos neste filtro. Troque de filtro ou adicione algo novo."
              actionLabel="Ver toda a biblioteca"
              actionIcon="albums-outline"
              onActionPress={() => setTab('all')}
              secondaryActionLabel="Pesquisar no TMDB"
              secondaryActionIcon="search"
              onSecondaryActionPress={() => router.push('/search')}
            />
          ) : undefined
        }
        ListFooterComponent={
          data && data.items.length > 0 ? (
            <View style={styles.footer}>
              <Button
                label="Cadastrar título manualmente"
                icon="create-outline"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/add')}
              />
              <AppText variant="caption" color={theme.colors.textMuted} align="center">
                Todos os dados ficam apenas neste dispositivo.
              </AppText>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <MediaListRow item={item} onPress={() => openItem(item.id, item.mediaType)} />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  header: {
    gap: 14,
    marginBottom: 16,
  },
  chips: {
    gap: 8,
    paddingRight: 20,
  },
  separator: {
    height: 10,
  },
  errorWrapper: {
    marginTop: 4,
  },
  skeletons: {
    gap: 10,
    marginTop: 4,
  },
  footer: {
    marginTop: 24,
    gap: 8,
    alignItems: 'center',
  },
});
