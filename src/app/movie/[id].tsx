import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  deleteMediaItem,
  getMediaItemWithProgress,
  refreshMovieMetadata,
  updateMediaReview,
  updateMediaStatus,
  updateMediaWatchProviders,
} from '@/database/repositories/mediaRepository';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { describeTmdbError } from '@/services/tmdb/client';
import { fetchImdbMetadata } from '@/services/imdb/cinemetaService';
import { refreshMediaImdb } from '@/services/imdb/refresh';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { Poster } from '@/components/ui/Poster';
import { AppText } from '@/components/ui/AppText';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { ErrorState, EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusPicker } from '@/components/forms/StatusPicker';
import { InfoRow } from '@/components/ui/InfoRow';
import { WatchHistorySection } from '@/components/media/WatchHistorySection';
import { MediaReviewCard } from '@/components/media/MediaReviewCard';
import { ImdbRatingBadge } from '@/components/media/ImdbRatingBadge';
import { WatchProvidersSection } from '@/components/media/WatchProvidersSection';
import { MediaHeaderActions } from '@/components/media/SeriesHeroHeader';
import { MediaRatingSheet } from '@/components/media/MediaRatingSheet';
import type { MediaReviewValue } from '@/components/media/MediaRatingSheet';
import { ShareReviewSheet } from '@/components/share/ShareReviewSheet';
import { STATUS_LABELS } from '@/features/library/domain/status';
import { formatDate, formatRelativeDate, formatRuntime } from '@/utils/date';
import { mediaTypeLabel } from '@/utils/format';
import type { LibraryStatus } from '@/types/models';

export default function MovieDetailScreen() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const movieId = Number(params.id ?? '');
  const validId = Number.isInteger(movieId) && movieId > 0;

  const { data: movie, loading, error, refresh } = useAsyncData(
    async () => {
      if (!validId) throw new Error('Filme inválido.');
      const item = await getMediaItemWithProgress(db, movieId);
      if (!item) throw new Error('Este filme não está mais na sua biblioteca.');
      return item;
    },
    [db, movieId, validId]
  );

  const [statusOpen, setStatusOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const [refreshingMetadata, setRefreshingMetadata] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [providersLoading, setProvidersLoading] = useState(false);
  const autoImdbRef = useRef<string | null>(null);

  // Busca os provedores sob demanda para filmes antigos que ainda não têm cache.
  useEffect(() => {
    if (!movie || movie.mediaType !== 'movie') return;
    if (movie.watchProviders !== null || !movie.tmdbId) return;

    let cancelled = false;
    void (async () => {
      setProvidersLoading(true);
      try {
        const details = await client.getMovieDetails(movie.tmdbId!);
        if (cancelled) return;
        await updateMediaWatchProviders(
          db,
          movie.id,
          details.watchProviders ?? {
            region: 'BR',
            link: null,
            flatrate: [],
            rent: [],
            buy: [],
          }
        );
        if (cancelled) return;
        refresh();
      } catch {
        // Silencioso: provedores são informação opcional.
      } finally {
        if (!cancelled) setProvidersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client, db, movie, refresh]);

  // Preenche o IMDb silenciosamente quando o filme ainda não tem nota.
  // A chave evita repetir a tentativa quando o mesmo item é recarregado.
  useEffect(() => {
    if (!movie || movie.mediaType !== 'movie') return;
    if (movie.imdbRating !== null) return;
    if (!movie.tmdbId && !movie.imdbId) return;

    const attemptKey = `${movie.id}:${movie.imdbRating ?? 'null'}`;
    if (autoImdbRef.current === attemptKey) return;
    autoImdbRef.current = attemptKey;

    let cancelled = false;
    void (async () => {
      try {
        const result = await refreshMediaImdb({ db, client, item: movie });
        if (!cancelled && result.imdbRating !== null) {
          bumpLibraryVersion();
        }
      } catch {
        // Silencioso: nota do IMDb é informação opcional e pode falhar offline.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client, db, movie]);

  /**
   * Atualiza o filme no TMDB (detalhes + `external_ids` + `watch/providers`)
   * e completa a nota do IMDb pela cadeia Cinemeta → JSON-LD → imdbapi.dev.
   */
  const refreshFromTmdb = async () => {
    if (!movie?.tmdbId) return;
    setRefreshingMetadata(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const details = await client.getMovieDetails(movie.tmdbId);
      const imdb = await fetchImdbMetadata(details.imdbId, 'movie');
      await refreshMovieMetadata(db, movie.id, {
        title: details.title,
        originalTitle: details.originalTitle,
        overview: details.overview,
        posterPath: details.posterPath,
        releaseYear: details.releaseYear,
        genres: details.genres,
        runtime: details.runtime,
        productionStatus: details.productionStatus,
        imdbId: details.imdbId,
        imdbRating: imdb.rating,
        watchProviders: details.watchProviders,
      });
      bumpLibraryVersion();
      refresh();
      setActionInfo('Metadados atualizados.');
    } catch (cause) {
      setActionError(describeTmdbError(cause));
    } finally {
      setRefreshingMetadata(false);
    }
  };

  const changeStatus = async (status: LibraryStatus) => {
    if (!movie) return;
    setBusy(true);
    setActionError(null);
    try {
      await updateMediaStatus(db, movie.id, status);
      bumpLibraryVersion();
      refresh();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const saveReview = async (review: MediaReviewValue) => {
    if (!movie) return;
    await updateMediaReview(db, movie.id, review);
    bumpLibraryVersion();
    refresh();
  };

  const toggleWatched = async () => {
    if (!movie) return;
    await changeStatus(movie.status === 'COMPLETED' ? 'PLANNED' : 'COMPLETED');
  };

  const canShare = Boolean(
    movie && (movie.userRating !== null || movie.notes?.trim())
  );

  const deleteMovie = async () => {
    if (!movie) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteMediaItem(db, movie.id);
      bumpLibraryVersion();
      setConfirmDelete(false);
      router.back();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
      setDeleting(false);
    }
  };

  return (
    <DetailScreen
      onBack={() => router.back()}
      headerRight={
        movie ? (
          <MediaHeaderActions
            canRefreshTmdb={movie.mediaType === 'movie' && Boolean(movie.tmdbId)}
            refreshing={refreshingMetadata}
            onRefreshTmdb={refreshFromTmdb}
            onDelete={() => setConfirmDelete(true)}
            refreshLabel="Atualizar metadados do filme"
            deleteLabel="Remover filme da biblioteca"
          />
        ) : undefined
      }
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading && !movie ? (
          <View style={styles.skeleton}>
            <Skeleton width={130} height={195} radius={14} />
            <Skeleton width="70%" height={22} />
            <Skeleton width="45%" height={14} />
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorWrapper}>
            <ErrorState message={error} onRetry={refresh} />
            <Button label="Voltar" variant="secondary" onPress={() => router.back()} />
          </View>
        ) : null}

        {movie && movie.mediaType !== 'movie' ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Este título é uma série"
            message="Abra o registro de série para gerenciar temporadas e episódios."
            actionLabel="Abrir série"
            onActionPress={() =>
              router.replace({ pathname: '/series/[id]', params: { id: String(movie.id) } })
            }
          />
        ) : null}

        {movie && movie.mediaType === 'movie' ? (
          <>
            <View style={styles.hero}>
              <Poster
                posterPath={movie.posterPath}
                title={movie.title}
                width={130}
                height={195}
                radius={14}
              />
              <View style={styles.heroText}>
                <AppText variant="title" numberOfLines={4}>
                  {movie.title}
                </AppText>
                {movie.originalTitle && movie.originalTitle !== movie.title ? (
                  <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
                    {movie.originalTitle}
                  </AppText>
                ) : null}
                <View style={styles.metaRow}>
                  <Badge label={mediaTypeLabel(movie.mediaType)} />
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {movie.releaseYear ?? 'Ano desconhecido'}
                  </AppText>
                  <ImdbRatingBadge rating={movie.imdbRating} />
                </View>
                {movie.runtime ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatRuntime(movie.runtime)}
                  </AppText>
                ) : null}
                <View style={styles.statusRow}>
                  <StatusBadge status={movie.status} />
                  <Button
                    label="Alterar"
                    variant="ghost"
                    size="sm"
                    onPress={() => setStatusOpen(true)}
                    disabled={busy}
                  />
                </View>
              </View>
            </View>

            <MediaReviewCard
              mediaType="movie"
              userRating={movie.userRating}
              notes={movie.notes}
              onPress={() => setRatingOpen(true)}
            />

            <View style={styles.actions}>
              <Button
                label={
                  movie.status === 'COMPLETED'
                    ? 'Marcar como não assistido'
                    : 'Marcar como assistido'
                }
                icon={movie.status === 'COMPLETED' ? 'refresh-outline' : 'checkmark'}
                onPress={toggleWatched}
                loading={busy}
                fullWidth
              />
              {canShare ? (
                <Button
                  label="Compartilhar avaliação"
                  icon="share-social-outline"
                  variant="secondary"
                  onPress={() => setShareOpen(true)}
                  fullWidth
                />
              ) : null}
            </View>

            {actionInfo ? (
              <View style={[styles.infoBox, { backgroundColor: theme.colors.accentSoft }]}>
                <AppText variant="caption" color={theme.colors.accent}>
                  {actionInfo}
                </AppText>
              </View>
            ) : null}

            {actionError ? (
              <View
                accessibilityRole="alert"
                style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
              >
                <AppText variant="caption" color={theme.colors.danger}>
                  {actionError}
                </AppText>
              </View>
            ) : null}

            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

            <WatchHistorySection mediaItemId={movie.id} />

            <WatchProvidersSection
              providers={movie.watchProviders}
              loading={providersLoading}
            />

            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

            {movie.overview ? (
              <View style={styles.block}>
                <AppText variant="subtitle">Sinopse</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {movie.overview}
                </AppText>
              </View>
            ) : null}

            {movie.genres.length > 0 ? (
              <View style={styles.block}>
                <AppText variant="subtitle">Gêneros</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {movie.genres.join(' · ')}
                </AppText>
              </View>
            ) : null}

            <View
              style={[
                styles.infoCard,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
              ]}
            >
              <InfoRow label="Adicionado" value={formatRelativeDate(movie.dateAdded)} />
              <InfoRow
                label="Concluído em"
                value={movie.completedAt ? formatDate(movie.completedAt) : 'Ainda não'}
              />
              <InfoRow label="Status atual" value={STATUS_LABELS[movie.status]} />
              <InfoRow
                label="Origem"
                value={movie.isManual ? 'Cadastro manual' : 'TMDB'}
              />
            </View>
          </>
        ) : null}
      </ScrollView>

      <StatusPicker
        visible={statusOpen}
        current={movie?.status ?? 'PLANNED'}
        onClose={() => setStatusOpen(false)}
        onSelect={(status) => {
          setStatusOpen(false);
          void changeStatus(status);
        }}
      />

      {movie && ratingOpen ? (
        <MediaRatingSheet
          key={`review-${movie.id}-${movie.updatedAt}`}
          visible
          mediaType="movie"
          title="Avaliar filme"
          initialRating={movie.userRating}
          initialNotes={movie.notes}
          onClose={() => setRatingOpen(false)}
          onSave={saveReview}
        />
      ) : null}

      {movie && shareOpen ? (
        <ShareReviewSheet
          data={{
            kind: 'movie',
            title: movie.title,
            subtitle: movie.releaseYear ? String(movie.releaseYear) : null,
            posterPath: movie.posterPath,
            rating: movie.userRating,
            notes: movie.notes,
          }}
          onClose={() => setShareOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        visible={confirmDelete}
        title="Remover da biblioteca?"
        message={`“${movie?.title ?? 'Este filme'}” e todo o histórico dele serão removidos deste dispositivo. Esta ação não pode ser desfeita.`}
        confirmLabel="Remover"
        destructive
        loading={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDelete(false);
        }}
        onConfirm={deleteMovie}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 20,
  },
  skeleton: {
    gap: 12,
  },
  errorWrapper: {
    gap: 12,
  },
  hero: {
    flexDirection: 'row',
    gap: 16,
  },
  heroText: {
    flex: 1,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  actions: {
    gap: 8,
  },
  block: {
    gap: 6,
  },
  infoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
  infoBox: {
    borderRadius: 12,
    padding: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
