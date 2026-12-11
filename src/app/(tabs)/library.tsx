import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  getLibraryCounts,
  listMediaWithProgress,
} from '@/database/repositories/mediaRepository';
import {
  getLibrarySort,
  setLibrarySort,
} from '@/database/repositories/settingsRepository';
import { getLibraryStats } from '@/database/repositories/statsRepository';
import {
  LIBRARY_TABS,
  STATUS_PLURAL_LABELS,
} from '@/features/library/domain/status';
import type { LibraryTabKey } from '@/features/library/domain/status';
import {
  groupLibraryItemsByStatus,
  LIBRARY_SORT_OPTIONS,
  sortLibraryItems,
} from '@/features/library/domain/sorting';
import type { LibrarySortOption } from '@/features/library/domain/sorting';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { TabScreenHeader } from '@/components/layout/TabScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Chip } from '@/components/ui/Chip';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { RowSkeleton } from '@/components/ui/Skeleton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { SegmentedOption } from '@/components/ui/SegmentedControl';
import { MediaListRow } from '@/components/media/MediaListRow';
import { StatsOverviewCard } from '@/components/media/StatsOverviewCard';
import { LibrarySortSheet } from '@/components/media/LibrarySortSheet';
import type { LibraryStatus, MediaItemWithProgress } from '@/types/models';

type LibraryTypeFilter = 'all' | 'movie' | 'series';
type LibraryStatusFilter = 'ALL' | LibraryStatus;

type LibraryRow =
  | { kind: 'section'; status: LibraryStatus; label: string; count: number }
  | { kind: 'item'; item: MediaItemWithProgress };

const EMPTY_ITEMS: MediaItemWithProgress[] = [];

const TYPE_OPTIONS: SegmentedOption<LibraryTypeFilter>[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Filmes', value: 'movie' },
  { label: 'Séries', value: 'series' },
];

const STATUS_FILTER_OPTIONS: { key: LibraryStatusFilter; label: string }[] = [
  { key: 'ALL', label: 'Todos' },
  { key: 'WATCHING', label: STATUS_PLURAL_LABELS.WATCHING },
  { key: 'PLANNED', label: STATUS_PLURAL_LABELS.PLANNED },
  { key: 'PAUSED', label: STATUS_PLURAL_LABELS.PAUSED },
  { key: 'COMPLETED', label: STATUS_PLURAL_LABELS.COMPLETED },
  { key: 'DROPPED', label: STATUS_PLURAL_LABELS.DROPPED },
];

type StatusCounts = Record<LibraryStatusFilter, number>;

function isTabKey(value: string | undefined): value is LibraryTabKey {
  return Boolean(value) && LIBRARY_TABS.some((tab) => tab.key === value);
}

function filtersFromTab(tab: LibraryTabKey): {
  type: LibraryTypeFilter;
  status: LibraryStatusFilter;
} {
  switch (tab) {
    case 'movies':
      return { type: 'movie', status: 'ALL' };
    case 'series':
      return { type: 'series', status: 'ALL' };
    case 'watching':
      return { type: 'all', status: 'WATCHING' };
    case 'planned':
      return { type: 'all', status: 'PLANNED' };
    case 'completed':
      return { type: 'all', status: 'COMPLETED' };
    case 'paused':
      return { type: 'all', status: 'PAUSED' };
    case 'dropped':
      return { type: 'all', status: 'DROPPED' };
    case 'all':
    default:
      return { type: 'all', status: 'ALL' };
  }
}

function emptyStatusCounts(): StatusCounts {
  return {
    ALL: 0,
    WATCHING: 0,
    PLANNED: 0,
    PAUSED: 0,
    COMPLETED: 0,
    DROPPED: 0,
  };
}

function buildRows(
  items: MediaItemWithProgress[],
  grouped: boolean
): LibraryRow[] {
  if (!grouped) {
    return items.map((item) => ({ kind: 'item', item }));
  }

  const rows: LibraryRow[] = [];
  for (const section of groupLibraryItemsByStatus(items)) {
    rows.push({
      kind: 'section',
      status: section.status,
      label: section.label,
      count: section.count,
    });
    for (const item of section.items) {
      rows.push({ kind: 'item', item });
    }
  }
  return rows;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default function LibraryScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const params = useLocalSearchParams<{ filter?: string }>();

  const initialFilters = filtersFromTab(isTabKey(params.filter) ? params.filter : 'all');
  const [typeFilter, setTypeFilter] = useState<LibraryTypeFilter>(initialFilters.type);
  const [statusFilter, setStatusFilter] = useState<LibraryStatusFilter>(
    initialFilters.status
  );
  const [search, setSearch] = useState('');
  const [lastFilterParam, setLastFilterParam] = useState(params.filter);
  const [sortBy, setSortBy] = useState<LibrarySortOption>('recent_activity');
  const [sortSheetVisible, setSortSheetVisible] = useState(false);
  const [sortSaveError, setSortSaveError] = useState<string | null>(null);
  const sortTouchedRef = useRef(false);

  // Carrega a preferência salva; falhas caem no padrão sem bloquear a tela.
  useEffect(() => {
    let active = true;
    void getLibrarySort(db)
      .then((stored) => {
        if (active && !sortTouchedRef.current) setSortBy(stored);
      })
      .catch(() => {
        // O padrão `recent_activity` continua válido se a leitura falhar.
      });
    return () => {
      active = false;
    };
  }, [db]);

  // Ajusta os filtros quando a navegação chega com um parâmetro novo (?filter=...).
  if (params.filter !== lastFilterParam) {
    setLastFilterParam(params.filter);
    if (isTabKey(params.filter)) {
      const next = filtersFromTab(params.filter);
      setTypeFilter(next.type);
      setStatusFilter(next.status);
    }
  }

  const { data, loading, refreshing, error, refresh } = useAsyncData(
    async () => {
      const [items, counts, stats] = await Promise.all([
        listMediaWithProgress(db, {
          mediaTypes: typeFilter === 'all' ? undefined : [typeFilter],
          search,
        }),
        getLibraryCounts(db),
        getLibraryStats(db),
      ]);
      return { items, counts, stats };
    },
    [db, typeFilter, search]
  );

  const items = data?.items ?? EMPTY_ITEMS;
  const trimmedSearch = search.trim();

  const statusCounts = useMemo(() => {
    const counts = emptyStatusCounts();
    counts.ALL = items.length;
    for (const item of items) {
      counts[item.status] += 1;
    }
    return counts;
  }, [items]);

  const visibleItems = useMemo(() => {
    const filtered =
      statusFilter === 'ALL'
        ? items
        : items.filter((item) => item.status === statusFilter);
    return sortLibraryItems(filtered, sortBy);
  }, [items, statusFilter, sortBy]);

  const isGrouped = sortBy === 'status' && statusFilter === 'ALL';
  const rows = useMemo(() => buildRows(visibleItems, isGrouped), [visibleItems, isGrouped]);

  const isInitialLoading = loading && data === null;
  const isLibraryEmpty = data?.counts.total === 0;
  const isSearchEmpty =
    !isLibraryEmpty && data !== null && items.length === 0 && trimmedSearch.length > 0;
  const isFilterEmpty = !isLibraryEmpty && !isSearchEmpty && data !== null && visibleItems.length === 0;

  const typeLabel = TYPE_OPTIONS.find((option) => option.value === typeFilter)?.label ?? 'Todos';
  const statusLabel =
    statusFilter === 'ALL' ? null : STATUS_PLURAL_LABELS[statusFilter];
  const activeFilterLabel =
    [typeFilter !== 'all' ? typeLabel : null, statusLabel].filter(Boolean).join(' · ') ||
    'todos os títulos';
  const currentSort =
    LIBRARY_SORT_OPTIONS.find((option) => option.value === sortBy) ??
    LIBRARY_SORT_OPTIONS[0]!;
  const refreshControl = useRefreshControl(refreshing, refresh);

  const clearFilters = () => {
    setTypeFilter('all');
    setStatusFilter('ALL');
  };

  const handleSelectSort = (option: LibrarySortOption) => {
    sortTouchedRef.current = true;
    setSortBy(option);
    setSortSheetVisible(false);
    setSortSaveError(null);
    void setLibrarySort(db, option).catch(() => {
      setSortSaveError('Não foi possível salvar a preferência de ordenação.');
    });
  };

  const openItem = (id: number, mediaType: 'movie' | 'series') => {
    router.push(
      mediaType === 'movie'
        ? { pathname: '/movie/[id]', params: { id: String(id) } }
        : { pathname: '/series/[id]', params: { id: String(id) } }
    );
  };

  return (
    <Screen scroll={false} padded={false} topPadding={0}>
      <FlatList
        data={rows}
        keyExtractor={(row) =>
          row.kind === 'section' ? `section-${row.status}` : `item-${row.item.id}`
        }
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <TabScreenHeader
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
                <View style={styles.headerActions}>
                  <Button
                    label="Ranking"
                    icon="trophy-outline"
                    variant="ghost"
                    size="sm"
                    onPress={() => router.push('/leaderboard')}
                    accessibilityHint="Abre o ranking pessoal de séries e filmes"
                  />
                  <Button
                    label="Resenhas"
                    icon="document-text-outline"
                    variant="ghost"
                    size="sm"
                    onPress={() => router.push('/reviews')}
                    accessibilityHint="Abre suas resenhas de séries e filmes"
                  />
                  <IconButton
                    icon="add"
                    accessibilityLabel="Cadastrar título manualmente"
                    onPress={() => router.push('/add')}
                    variant="surface"
                  />
                </View>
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

            <View style={styles.filters}>
              <SegmentedControl
                options={TYPE_OPTIONS}
                value={typeFilter}
                onChange={setTypeFilter}
                accessibilityLabel="Filtrar por tipo de título"
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {STATUS_FILTER_OPTIONS.map((option) => {
                  const count = statusCounts[option.key];
                  return (
                    <Chip
                      key={option.key}
                      label={option.label}
                      selected={statusFilter === option.key}
                      count={count}
                      onPress={() => setStatusFilter(option.key)}
                      accessibilityLabel={
                        option.key === 'ALL'
                          ? `Mostrar todos os títulos, ${pluralize(count, 'título', 'títulos')}`
                          : `Filtrar por ${option.label}, ${pluralize(
                              count,
                              'título',
                              'títulos'
                            )}`
                      }
                    />
                  );
                })}
              </ScrollView>
            </View>

            {data && data.stats.totalTitles > 0 ? (
              <StatsOverviewCard stats={data.stats} />
            ) : null}

            <View style={styles.actionBar}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                {pluralize(visibleItems.length, 'resultado', 'resultados')}
              </AppText>
              <Button
                label={`Ordenar: ${currentSort.shortLabel}`}
                icon="swap-vertical"
                variant="ghost"
                size="sm"
                onPress={() => setSortSheetVisible(true)}
                accessibilityHint="Abre as opções de ordenação da biblioteca"
              />
            </View>

            {sortSaveError ? (
              <AppText variant="caption" color={theme.colors.danger}>
                {sortSaveError}
              </AppText>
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
              message={`Nenhum título corresponde a “${trimmedSearch}” nos filtros atuais.`}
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
              title={`Nada em “${activeFilterLabel}”`}
              message="Você ainda não tem títulos com estes filtros. Combine outro tipo ou status."
              actionLabel="Limpar filtros"
              actionIcon="albums-outline"
              onActionPress={clearFilters}
              secondaryActionLabel="Pesquisar no TMDB"
              secondaryActionIcon="search"
              onSecondaryActionPress={() => router.push('/search')}
            />
          ) : undefined
        }
        ListFooterComponent={
          visibleItems.length > 0 ? (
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
        renderItem={({ item: row }) =>
          row.kind === 'section' ? (
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${row.label}, ${pluralize(row.count, 'título', 'títulos')}`}
              style={styles.sectionHeader}
            >
              <View style={styles.sectionLabel}>
                <View
                  style={[
                    styles.sectionDot,
                    { backgroundColor: theme.statusColor(row.status) },
                  ]}
                />
                <AppText variant="label" color={theme.colors.textSecondary}>
                  {row.label}
                </AppText>
              </View>
              <AppText variant="caption" color={theme.colors.textMuted}>
                {row.count}
              </AppText>
            </View>
          ) : (
            <MediaListRow
              item={row.item}
              onPress={() => openItem(row.item.id, row.item.mediaType)}
            />
          )
        }
      />

      <LibrarySortSheet
        visible={sortSheetVisible}
        selected={sortBy}
        onSelect={handleSelectSort}
        onClose={() => setSortSheetVisible(false)}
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filters: {
    gap: 10,
  },
  chips: {
    gap: 8,
    paddingRight: 20,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 4,
  },
  sectionLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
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
