import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  getContinueWatching,
  getNextEpisodes,
  getRecentlyAdded,
} from '@/database/repositories/mediaRepository';
import { useAsyncData, useRefreshControl } from '@/hooks/useAsyncData';
import { useLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { IconButton } from '@/components/ui/IconButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AppText } from '@/components/ui/AppText';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { RowSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { MediaCard } from '@/components/media/MediaCard';
import { NextEpisodeCard } from '@/components/media/NextEpisodeCard';
import { POSTER_WIDTH } from '@/theme/tokens';

export default function HomeScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const libraryVersion = useLibraryVersion();

  const { data, loading, error, refresh } = useAsyncData(
    async () => {
      const [continueWatching, nextEpisodes, recentlyAdded] = await Promise.all([
        getContinueWatching(db, 10),
        getNextEpisodes(db, 10),
        getRecentlyAdded(db, 10),
      ]);
      return { continueWatching, nextEpisodes, recentlyAdded };
    },
    [db, libraryVersion]
  );

  const isInitialLoading = loading && data === null;
  const isEmpty =
    data !== null &&
    data.continueWatching.length === 0 &&
    data.nextEpisodes.length === 0 &&
    data.recentlyAdded.length === 0;

  const refreshControl = useRefreshControl(loading && data !== null, refresh);

  return (
    <Screen refreshControl={refreshControl}>
      <ScreenHeader
        eyebrow="Sua coleção"
        title="Início"
        subtitle="O que assistir agora, sem pressa."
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
        <View style={styles.block}>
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
          />
          <View style={styles.emptyActions}>
            <Button
              label="Pesquisar no TMDB"
              icon="search"
              onPress={() => router.push('/search')}
              fullWidth
            />
            <Button
              label="Cadastrar manualmente"
              icon="create-outline"
              variant="secondary"
              onPress={() => router.push('/add')}
              fullWidth
            />
          </View>
        </View>
      ) : null}

      {data && data.continueWatching.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Continuar assistindo"
            subtitle="Séries que você está acompanhando"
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
            {data.continueWatching.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                width={POSTER_WIDTH}
                onPress={() =>
                  router.push({ pathname: '/series/[id]', params: { id: String(item.id) } })
                }
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {data && data.nextEpisodes.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Próximos episódios"
            subtitle="Retome de onde parou"
          />
          <View style={styles.stack}>
            {data.nextEpisodes.map((item) => (
              <NextEpisodeCard
                key={item.mediaItemId}
                item={item}
                onPress={() =>
                  router.push({
                    pathname: '/series/[id]',
                    params: { id: String(item.mediaItemId) },
                  })
                }
              />
            ))}
          </View>
        </View>
      ) : null}

      {data && data.recentlyAdded.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Adicionados recentemente"
            subtitle="Novidades na sua biblioteca"
            actionLabel="Ver tudo"
            actionAccessibilityLabel="Ver toda a biblioteca"
            onActionPress={() => router.push('/library')}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {data.recentlyAdded.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                width={POSTER_WIDTH}
                onPress={() =>
                  router.push(
                    item.mediaType === 'movie'
                      ? { pathname: '/movie/[id]', params: { id: String(item.id) } }
                      : { pathname: '/series/[id]', params: { id: String(item.id) } }
                  )
                }
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {data && data.continueWatching.length === 0 && data.recentlyAdded.length > 0 ? (
        <View style={styles.hint}>
          <AppText variant="caption" color={theme.colors.textMuted} align="center">
            Marque uma série como “Assistindo” para vê-la aqui e acompanhar o próximo episódio.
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
  section: {
    marginBottom: 28,
  },
  horizontalList: {
    gap: 12,
    paddingRight: 20,
  },
  stack: {
    gap: 10,
  },
  emptyActions: {
    gap: 10,
    marginTop: 4,
  },
  skeletonTitle: {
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
