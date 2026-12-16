import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Poster } from '@/components/ui/Poster';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  RECOMMENDATION_PAGE_SIZE,
  availableRecommendationSources,
  filterRecommendationFeed,
  paginateRecommendationFeed,
  recommendationEntryKey,
  type RecommendationFeedEntry,
  type RecommendationTypeFilter,
} from '@/features/recommendations/domain/recommendationFeed';
import { useRecommendationFeed } from '@/features/recommendations/useRecommendationFeed';
import { useRefreshControl } from '@/hooks/useAsyncData';
import { mediaTypeLabel } from '@/utils/format';

const TYPE_OPTIONS: { label: string; value: RecommendationTypeFilter }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Filmes', value: 'movie' },
  { label: 'Séries', value: 'series' },
];

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function openPreview(entry: RecommendationFeedEntry) {
  router.push({
    pathname: '/preview',
    params: {
      tmdbId: String(entry.item.tmdbId),
      mediaType: entry.item.mediaType,
    },
  });
}

function RecommendationRow({ entry }: { entry: RecommendationFeedEntry }) {
  const theme = useTheme();
  const { item } = entry;
  const meta = [
    item.releaseYear ? String(item.releaseYear) : null,
    mediaTypeLabel(item.mediaType),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}, recomendado porque você gostou de ${entry.sourceTitle}`}
      accessibilityHint="Abre a prévia do título no TMDB"
      onPress={() => openPreview(entry)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Poster
        posterPath={item.posterPath}
        title={item.title}
        width={56}
        height={84}
        radius={8}
      />
      <View style={styles.rowContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {item.title}
        </AppText>
        <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
          {meta}
        </AppText>
        <View
          style={[
            styles.sourceChip,
            { backgroundColor: theme.statusSoftColor('REWATCHING') },
          ]}
        >
          <Ionicons
            name={entry.sourceMediaType === 'series' ? 'tv-outline' : 'film-outline'}
            size={11}
            color={theme.statusColor('REWATCHING')}
          />
          <AppText
            variant="caption"
            color={theme.statusColor('REWATCHING')}
            numberOfLines={1}
            style={styles.sourceText}
          >
            Porque você gostou de {entry.sourceTitle}
          </AppText>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
    </Pressable>
  );
}

export default function RecommendationsScreen() {
  const theme = useTheme();
  const { loading, refreshing, error, refresh, entries, sources } = useRecommendationFeed();

  const [type, setType] = useState<RecommendationTypeFilter>('all');
  const [sourceKey, setSourceKey] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(RECOMMENDATION_PAGE_SIZE);

  const changeType = (next: RecommendationTypeFilter) => {
    setType(next);
    setVisibleCount(RECOMMENDATION_PAGE_SIZE);
  };

  const changeSource = (next: string | null) => {
    setSourceKey(next);
    setVisibleCount(RECOMMENDATION_PAGE_SIZE);
  };

  const filtered = useMemo(
    () => filterRecommendationFeed(entries, type, sourceKey),
    [entries, type, sourceKey]
  );

  const visible = useMemo(
    () => paginateRecommendationFeed(filtered, visibleCount),
    [filtered, visibleCount]
  );

  const sourceOptions = useMemo(() => availableRecommendationSources(filtered), [filtered]);
  const allSourceOptions = useMemo(() => availableRecommendationSources(entries), [entries]);
  const options = sourceOptions.length > 0 ? sourceOptions : allSourceOptions;

  const hasMore = visible.length < filtered.length;
  const isInitialLoading = loading && entries.length === 0;
  const refreshControl = useRefreshControl(refreshing, refresh);

  const loadMore = () => {
    if (!hasMore || loading) return;
    setVisibleCount((current) => current + RECOMMENDATION_PAGE_SIZE);
  };

  const clearFilters = () => {
    setType('all');
    setSourceKey(null);
    setVisibleCount(RECOMMENDATION_PAGE_SIZE);
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <AppText variant="caption" color={theme.colors.textMuted}>
        Sugestões do TMDB a partir dos filmes e séries que você mais bem avaliou. Títulos já
        salvos na biblioteca ficam de fora.
      </AppText>

      <SegmentedControl
        options={TYPE_OPTIONS}
        value={type}
        onChange={changeType}
        accessibilityLabel="Filtrar recomendações por tipo"
      />

      {options.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: sourceKey === null }}
            onPress={() => changeSource(null)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor:
                  sourceKey === null ? theme.colors.accentSoft : theme.colors.surfaceMuted,
                borderColor:
                  sourceKey === null ? theme.colors.accent : theme.colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <AppText
              variant="caption"
              color={sourceKey === null ? theme.colors.accent : theme.colors.textSecondary}
            >
              Todas as bases
            </AppText>
          </Pressable>
          {options.map((source) => {
            const selected = sourceKey === source.key;
            return (
              <Pressable
                key={source.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => changeSource(selected ? null : source.key)}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? theme.colors.accentSoft
                      : theme.colors.surfaceMuted,
                    borderColor: selected ? theme.colors.accent : theme.colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  color={selected ? theme.colors.accent : theme.colors.textSecondary}
                  numberOfLines={1}
                >
                  {source.title}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {entries.length > 0 ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          {pluralize(filtered.length, 'recomendação', 'recomendações')}
          {sources.length > 0
            ? ` · ${pluralize(sources.length, 'base', 'bases')} da sua biblioteca`
            : ''}
        </AppText>
      ) : null}

      {error ? <ErrorState message={error} onRetry={refresh} compact /> : null}

      {isInitialLoading ? (
        <View style={styles.skeletons}>
          <Skeleton width="100%" height={96} radius={14} />
          <Skeleton width="100%" height={96} radius={14} />
          <Skeleton width="100%" height={96} radius={14} />
        </View>
      ) : null}
    </View>
  );

  const renderEmpty = () => {
    if (isInitialLoading || error) return undefined;

    if (sources.length === 0) {
      return (
        <EmptyState
          icon="sparkles-outline"
          title="Ainda sem sugestões personalizadas"
          message="Conclua e avalie com nota 7,0 ou mais pelo menos um filme ou série. As recomendações usam esses títulos como base."
          actionLabel="Ir para a Biblioteca"
          actionIcon="albums-outline"
          onActionPress={() => router.push('/library')}
        />
      );
    }

    return (
      <EmptyState
        icon="checkmark-done-outline"
        title="Nenhuma recomendação com esses filtros"
        message="Tudo o que apareceu já está na sua biblioteca, ou os filtros não retornaram títulos novos."
        actionLabel="Limpar filtros"
        onActionPress={clearFilters}
      />
    );
  };

  return (
    <DetailScreen onBack={() => router.back()} title="Recomendações">
      <FlatList
        data={visible}
        keyExtractor={(entry) => recommendationEntryKey(entry)}
        renderItem={({ item }) => <RecommendationRow entry={item} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={renderHeader()}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={
          filtered.length > 0 ? (
            <View style={styles.footer}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                {visible.length} de {pluralize(filtered.length, 'título', 'títulos')}
              </AppText>
              {hasMore ? (
                <Button
                  label="Carregar mais"
                  icon="add-circle-outline"
                  variant="secondary"
                  size="sm"
                  onPress={loadMore}
                  disabled={loading}
                  loading={loading}
                />
              ) : null}
            </View>
          ) : undefined
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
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
    gap: 12,
    marginBottom: 14,
  },
  chips: {
    gap: 8,
    paddingRight: 20,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: 220,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  rowContent: {
    flex: 1,
    gap: 3,
  },
  sourceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  sourceText: {
    flexShrink: 1,
    fontSize: 10,
    lineHeight: 13,
  },
  separator: {
    height: 8,
  },
  skeletons: {
    gap: 8,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
  },
});
