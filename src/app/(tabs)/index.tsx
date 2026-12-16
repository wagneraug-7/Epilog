import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { getNextEpisodes, listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { getRecentWatchHistory } from '@/database/repositories/watchHistoryRepository';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { TabScreenHeader } from '@/components/layout/TabScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { RowSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { HeroRecommendationCard } from '@/components/media/HeroRecommendationCard';
import { ExternalRecommendationSection } from '@/components/media/ExternalRecommendationSection';
import { MediaShelfSection } from '@/components/media/MediaShelfSection';
import { NextEpisodeCard } from '@/components/media/NextEpisodeCard';
import { RecentWatchCard } from '@/components/media/RecentWatchCard';
import {
  buildSmartShelves,
  pickHeroRecommendation,
} from '@/features/library/domain/recommendations';
import { useExternalRecommendations } from '@/features/home/useExternalRecommendations';
import { POSTER_WIDTH } from '@/theme/tokens';
import type { MediaItemWithProgress, RecentWatchEvent } from '@/types/models';
import type { TmdbSearchItem } from '@/services/tmdb/types';

export default function HomeScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const libraryVersion = useLibraryVersion();

  const { data, loading, refreshing, error, refresh } = useAsyncData(
    async () => {
      const [items, nextEpisodes, recentWatchHistory] = await Promise.all([
        listMediaWithProgress(db),
        getNextEpisodes(db, 10),
        getRecentWatchHistory(db, 12),
      ]);
      return { items, nextEpisodes, recentWatchHistory };
    },
    [db, libraryVersion]
  );

  const items = useMemo(() => data?.items ?? [], [data]);
  const recommendation = useMemo(() => pickHeroRecommendation(items), [items]);
  const shelves = useMemo(() => buildSmartShelves(items), [items]);
  const externalRecommendations = useExternalRecommendations(items);
  const recentlyAdded = useMemo(
    () => [...items].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded)).slice(0, 10),
    [items]
  );
  const hasWatchingSeries = useMemo(
    () => items.some((item) => item.mediaType === 'series' && item.status === 'WATCHING'),
    [items]
  );

  const isInitialLoading = loading && data === null;
  const isEmpty = data !== null && items.length === 0;

  const openItem = (item: MediaItemWithProgress) => {
    router.push(
      item.mediaType === 'movie'
        ? { pathname: '/movie/[id]', params: { id: String(item.id) } }
        : { pathname: '/series/[id]', params: { id: String(item.id) } }
    );
  };

  const openWatchEvent = (event: RecentWatchEvent) => {
    if (event.mediaType === 'movie') {
      router.push({ pathname: '/movie/[id]', params: { id: String(event.mediaItemId) } });
      return;
    }
    if (event.seasonId !== null) {
      router.push({
        pathname: '/series/[id]/season/[seasonId]',
        params: { id: String(event.mediaItemId), seasonId: String(event.seasonId) },
      });
      return;
    }
    router.push({ pathname: '/series/[id]', params: { id: String(event.mediaItemId) } });
  };

  const openExternalRecommendation = (item: TmdbSearchItem) => {
    router.push({
      pathname: '/preview',
      params: { tmdbId: String(item.tmdbId), mediaType: item.mediaType },
    });
  };

  const refreshControl = useRefreshControl(refreshing, refresh);

  return (
    <Screen refreshControl={refreshControl} topPadding={0}>
      <TabScreenHeader
        eyebrow="Sua coleção"
        title="Início"
        subtitle="Sugestões, retomadas e sua linha do tempo."
        right={
          <IconButton
            icon="add"
            accessibilityLabel="Cadastrar título manualmente"
            onPress={() => router.push('/add')}
            variant="surface"
          />
        }
      />

      {error ? (
        <View style={styles.block}>
          <ErrorState message={error} onRetry={refresh} />
        </View>
      ) : null}

      {isInitialLoading ? (
        <View
          style={styles.block}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Carregando o conteúdo da tela inicial"
        >
          <Skeleton width="100%" height={168} radius={18} />
          <Skeleton width="55%" height={18} style={styles.skeletonTitle} />
          <View style={styles.skeletonRows}>
            <RowSkeleton />
            <RowSkeleton />
          </View>
          <View style={styles.skeletonCards}>
            <Skeleton width={POSTER_WIDTH} height={POSTER_WIDTH * 1.5} radius={12} />
            <Skeleton width={POSTER_WIDTH} height={POSTER_WIDTH * 1.5} radius={12} />
            <Skeleton width={POSTER_WIDTH} height={POSTER_WIDTH * 1.5} radius={12} />
          </View>
        </View>
      ) : null}

      {isEmpty ? (
        <View style={styles.block}>
          <EmptyState
            icon="film-outline"
            title="Sua biblioteca começa aqui"
            message="Adicione filmes e séries para acompanhar episódios, progresso e tudo o que já assistiu."
            actionLabel="Pesquisar no TMDB"
            actionIcon="search"
            onActionPress={() => router.push('/search')}
            secondaryActionLabel="Cadastrar manualmente"
            secondaryActionIcon="create-outline"
            onSecondaryActionPress={() => router.push('/add')}
          />
        </View>
      ) : null}

      {recommendation ? (
        <View style={styles.heroSection}>
          <SectionHeader
            title="Sugestão para hoje"
            subtitle="Escolhida a partir da sua biblioteca"
          />
          <HeroRecommendationCard
            recommendation={recommendation}
            onPress={() => openItem(recommendation.item)}
          />
        </View>
      ) : null}

      {data && data.nextEpisodes.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Continuar assistindo"
            subtitle="Retome do próximo episódio"
            actionLabel="Ver biblioteca"
            actionAccessibilityLabel="Ver todas as séries em andamento"
            onActionPress={() =>
              router.push({ pathname: '/library', params: { filter: 'watching' } })
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {data.nextEpisodes.map((item) => (
              <View key={item.mediaItemId} style={styles.carouselCard}>
                <NextEpisodeCard
                  item={item}
                  onPress={() =>
                    router.push({
                      pathname: '/series/[id]',
                      params: { id: String(item.mediaItemId) },
                    })
                  }
                />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {shelves.map((shelf) => (
        <MediaShelfSection
          key={shelf.key}
          title={shelf.title}
          subtitle={shelf.subtitle}
          items={shelf.items}
          onPressItem={openItem}
        />
      ))}

      <MediaShelfSection
        title="Adicionados recentemente"
        subtitle="Novidades na sua biblioteca"
        items={recentlyAdded}
        onPressItem={openItem}
      />

      {externalRecommendations.series ? (
        <ExternalRecommendationSection
          title="Séries baseadas no que você mais gostou"
          subtitle={`Baseado em ${externalRecommendations.series.sourceTitle}`}
          items={externalRecommendations.series.items}
          onPressItem={openExternalRecommendation}
          actionLabel="Ver mais"
          onActionPress={() => router.push('/recommendations')}
        />
      ) : null}

      {externalRecommendations.movie ? (
        <ExternalRecommendationSection
          title="Filmes baseados no que você mais gostou"
          subtitle={`Baseado em ${externalRecommendations.movie.sourceTitle}`}
          items={externalRecommendations.movie.items}
          onPressItem={openExternalRecommendation}
          actionLabel="Ver mais"
          onActionPress={() => router.push('/recommendations')}
        />
      ) : null}

      {!externalRecommendations.series && !externalRecommendations.movie ? (
        <View style={styles.section}>
          <SectionHeader
            title="Recomendações"
            subtitle="Sugestões a partir dos títulos que você mais gostou"
            actionLabel="Ver mais"
            actionAccessibilityLabel="Abrir a tela de recomendações"
            onActionPress={() => router.push('/recommendations')}
          />
        </View>
      ) : null}

      {data && data.recentWatchHistory.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Assistidos recentemente"
            subtitle="Sua linha do tempo de visualizações"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {data.recentWatchHistory.map((event) => (
              <View key={event.id} style={styles.recentCard}>
                <RecentWatchCard event={event} onPress={() => openWatchEvent(event)} />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {data && items.length > 0 && !hasWatchingSeries ? (
        <View style={styles.hint}>
          <AppText variant="caption" color={theme.colors.textMuted} align="center">
            Marque uma série como “Assistindo” para acompanhar o próximo episódio aqui.
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
    marginBottom: 24,
  },
  heroSection: {
    marginBottom: 28,
  },
  section: {
    marginBottom: 28,
  },
  horizontalList: {
    gap: 12,
    paddingRight: 20,
  },
  carouselCard: {
    width: 300,
  },
  recentCard: {
    width: 300,
  },
  skeletonTitle: {
    marginTop: 8,
    marginBottom: 4,
  },
  skeletonRows: {
    gap: 10,
  },
  skeletonCards: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  hint: {
    marginTop: 4,
    paddingHorizontal: 12,
  },
});
