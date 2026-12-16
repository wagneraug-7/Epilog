import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  deleteMediaItem,
  getMediaItemWithProgress,
  updateMediaReview,
  updateMediaStatus,
  updateMediaWatchProviders,
} from '@/database/repositories/mediaRepository';
import {
  DuplicateSeasonError,
  addSeason,
  deleteSeason,
  getSeasonsWithProgress,
  getSeriesEpisodes,
  refreshSeriesMetadata,
  setEpisodeWatched,
  setSeasonWatched,
  updateSeason,
} from '@/database/repositories/seriesRepository';
import {
  cancelSeriesRewatch,
  decrementRewatchCount,
  startSeriesRewatch,
} from '@/database/repositories/rewatchRepository';
import { formatDate, isEpisodeAired } from '@/utils/date';
import {
  computeSeriesProgress,
  suggestSeriesCompletion,
} from '@/features/series/domain/progress';
import { STATUS_LABELS } from '@/features/library/domain/status';
import { REVIEW_LOCKED_HINT, canReviewMedia } from '@/features/library/domain/reviewAccess';
import {
  canStartSeriesRewatch,
  isRewatchActive,
  rewatchCountLabel,
} from '@/features/series/domain/rewatch';
import { toGeneratedSeasonsFromBundle } from '@/features/media/domain/tmdbImport';
import { fetchImdbMetadata } from '@/services/imdb/cinemetaService';
import { refreshMediaImdb } from '@/services/imdb/refresh';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { describeTmdbError } from '@/services/tmdb/client';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusPicker } from '@/components/forms/StatusPicker';
import { InfoRow } from '@/components/ui/InfoRow';
import { SeriesHeroHeader, MediaHeaderActions } from '@/components/media/SeriesHeroHeader';
import { SeriesProgressCard } from '@/components/media/SeriesProgressCard';
import { SeasonListItem } from '@/components/media/SeasonListItem';
import { SeasonFormSheet } from '@/components/media/SeasonFormSheet';
import type { SeasonFormValues } from '@/components/media/SeasonFormSheet';
import { MediaRatingSheet } from '@/components/media/MediaRatingSheet';
import type { MediaReviewValue } from '@/components/media/MediaRatingSheet';
import { WatchProvidersSection } from '@/components/media/WatchProvidersSection';
import { ShareReviewSheet } from '@/components/share/ShareReviewSheet';
import type { LibraryStatus, SeasonWithProgress } from '@/types/models';

interface SeasonEditorState {
  mode: 'add' | 'edit';
  seasonId: number | null;
  name: string;
  seasonNumber?: number;
}

export default function SeriesDetailScreen() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const seriesId = Number(params.id ?? '');
  const validId = Number.isInteger(seriesId) && seriesId > 0;

  const { data, loading, error, refresh } = useAsyncData(
    async () => {
      if (!validId) throw new Error('Série inválida.');
      const item = await getMediaItemWithProgress(db, seriesId);
      if (!item) throw new Error('Esta série não está mais na sua biblioteca.');
      const [seasons, episodes] = await Promise.all([
        getSeasonsWithProgress(db, seriesId),
        getSeriesEpisodes(db, seriesId),
      ]);
      return {
        item,
        seasons,
        episodes,
        progress: computeSeriesProgress(episodes),
      };
    },
    [db, seriesId, validId]
  );

  const [statusOpen, setStatusOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteSeason, setConfirmDeleteSeason] = useState<number | null>(null);
  const [confirmCancelRewatch, setConfirmCancelRewatch] = useState(false);
  const [confirmDecrementRewatch, setConfirmDecrementRewatch] = useState(false);
  const [seasonEditor, setSeasonEditor] = useState<SeasonEditorState | null>(null);
  const [seasonError, setSeasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshingMetadata, setRefreshingMetadata] = useState(false);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const autoImdbRef = useRef<string | null>(null);

  const item = data?.item;
  const progress = data?.progress;
  const canShare = Boolean(
    item && (item.userRating !== null || item.notes?.trim())
  );
  const ratingLocked = item ? !canReviewMedia(item.status) : false;
  const rewatchActive = item ? isRewatchActive(item.status) : false;
  const canStartRewatch = item ? canStartSeriesRewatch(item) : false;
  const episodes = useMemo(() => data?.episodes ?? [], [data]);
  const seasons = useMemo(() => data?.seasons ?? [], [data]);
  const regularSeasons = useMemo(
    () => seasons.filter((season) => season.seasonNumber > 0),
    [seasons]
  );
  const orderedSeasons = useMemo(
    () => [
      ...regularSeasons,
      ...seasons.filter((season) => season.seasonNumber === 0),
    ],
    [regularSeasons, seasons]
  );
  const nextSeasonNumber = useMemo(
    () => seasons.reduce((max, season) => Math.max(max, season.seasonNumber), 0) + 1,
    [seasons]
  );

  useEffect(() => {
    if (!item || item.mediaType !== 'series') return;
    if (item.watchProviders !== null || !item.tmdbId) return;

    let cancelled = false;
    void (async () => {
      setProvidersLoading(true);
      try {
        const details = await client.getSeriesDetails(item.tmdbId!);
        if (cancelled) return;
        await updateMediaWatchProviders(
          db,
          item.id,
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
      } finally {
        if (!cancelled) setProvidersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client, db, item, refresh]);

  useEffect(() => {
    if (!item || item.mediaType !== 'series') return;
    if (item.imdbRating !== null) return;
    if (!item.tmdbId && !item.imdbId) return;

    const attemptKey = `${item.id}:${item.imdbRating ?? 'null'}`;
    if (autoImdbRef.current === attemptKey) return;
    autoImdbRef.current = attemptKey;

    let cancelled = false;
    void (async () => {
      try {
        const result = await refreshMediaImdb({ db, client, item });
        if (cancelled) return;
        if (result.imdbRating !== null || result.episodesUpdated > 0) {
          bumpLibraryVersion();
        }
      } catch {
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client, db, item]);

  const airedUnwatched = useMemo(
    () =>
      episodes.filter(
        (episode) =>
          episode.seasonNumber > 0 && !episode.watched && isEpisodeAired(episode)
      ).length,
    [episodes]
  );

  const nextEpisode = progress?.nextEpisode ?? null;
  const nextEpisodeRecord = useMemo(() => {
    if (!nextEpisode) return null;
    return (
      episodes.find(
        (episode) =>
          episode.seasonNumber === nextEpisode.seasonNumber &&
          episode.episodeNumber === nextEpisode.episodeNumber
      ) ?? null
    );
  }, [episodes, nextEpisode]);

  const completionSuggested =
    item && progress
      ? item.status !== 'COMPLETED' &&
        suggestSeriesCompletion(item.productionStatus, progress)
      : false;

  const seasonToDelete = seasons.find((season) => season.id === confirmDeleteSeason) ?? null;

  const changeStatus = async (status: LibraryStatus) => {
    if (!item) return;
    setBusy(true);
    setActionError(null);
    try {
      await updateMediaStatus(db, item.id, status);
      bumpLibraryVersion();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const saveReview = async (review: MediaReviewValue) => {
    if (!item) return;
    await updateMediaReview(db, item.id, review);
    bumpLibraryVersion();
  };

  const promptRewatchCompleted = () => {
    Alert.alert(
      'Ciclo de reassistida concluído',
      'Você terminou mais uma vez esta série. Quer atualizar sua nota ou resenha?',
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Revisar', onPress: () => setRatingOpen(true) },
      ]
    );
  };

  const openRating = () => {
    if (ratingLocked) {
      setActionInfo(REVIEW_LOCKED_HINT);
      return;
    }
    setRatingOpen(true);
  };

  const startRewatch = async () => {
    if (!item) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      await startSeriesRewatch(db, item.id);
      bumpLibraryVersion();
      setActionInfo(
        'Reassistida iniciada. Os episódios regulares foram desmarcados para o novo ciclo.'
      );
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const cancelRewatch = async () => {
    if (!item) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      await cancelSeriesRewatch(db, item.id);
      setConfirmCancelRewatch(false);
      bumpLibraryVersion();
      setActionInfo('Reassistida cancelada. A série voltou para Concluído sem somar um ciclo.');
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const undoRewatchCycle = async () => {
    if (!item) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const count = await decrementRewatchCount(db, item.id);
      setConfirmDecrementRewatch(false);
      bumpLibraryVersion();
      setActionInfo(
        count === 0
          ? 'Contador de reassistidas zerado. Episódios e histórico foram preservados.'
          : `Contador de reassistidas ajustado para ${count}.`
      );
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const markNext = async () => {
    if (!nextEpisodeRecord) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const result = await setEpisodeWatched(db, nextEpisodeRecord.id, true);
      bumpLibraryVersion();
      if (result.rewatchCompleted) promptRewatchCompleted();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const toggleSeason = async (seasonId: number, watched: boolean) => {
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const result = await setSeasonWatched(db, seasonId, watched);
      bumpLibraryVersion();
      if (result.rewatchCompleted) promptRewatchCompleted();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const refreshFromTmdb = async () => {
    if (!item?.tmdbId) return;
    setRefreshingMetadata(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const bundle = await client.getSeriesBundle(item.tmdbId);
      const imdb = await fetchImdbMetadata(bundle.media.imdbId, 'series');
      const seasonsToApply = toGeneratedSeasonsFromBundle(bundle, imdb.episodes);
      await refreshSeriesMetadata(db, item.id, {
        title: bundle.media.title,
        originalTitle: bundle.media.originalTitle,
        overview: bundle.media.overview,
        posterPath: bundle.media.posterPath,
        releaseYear: bundle.media.releaseYear,
        genres: bundle.media.genres,
        runtime: bundle.media.runtime,
        productionStatus: bundle.media.productionStatus,
        totalSeasons:
          seasonsToApply.filter((season) => season.seasonNumber > 0).length ||
          bundle.media.totalSeasons,
        imdbId: bundle.media.imdbId,
        imdbRating: imdb.rating,
        watchProviders: bundle.media.watchProviders,
        seasons: seasonsToApply,
      });
      bumpLibraryVersion();
      setActionInfo(
        bundle.warnings.length > 0
          ? `Metadados atualizados. ${bundle.warnings.join(' ')}`
          : 'Metadados atualizados sem alterar seu histórico.'
      );
    } catch (cause) {
      setActionError(describeTmdbError(cause));
    } finally {
      setRefreshingMetadata(false);
    }
  };

  const openAddSeason = () => {
    setSeasonError(null);
    setSeasonEditor({
      mode: 'add',
      seasonId: null,
      name: '',
      seasonNumber: nextSeasonNumber,
    });
  };

  const openEditSeason = (season: SeasonWithProgress) => {
    setSeasonError(null);
    setSeasonEditor({
      mode: 'edit',
      seasonId: season.id,
      name: season.name ?? '',
    });
  };

  const saveSeason = async (values: SeasonFormValues) => {
    if (!item || !seasonEditor) return;
    setSeasonError(null);
    setBusy(true);
    try {
      if (seasonEditor.mode === 'add') {
        await addSeason(db, item.id, {
          seasonNumber: values.seasonNumber,
          name: values.name,
        });
      } else if (seasonEditor.seasonId) {
        await updateSeason(db, seasonEditor.seasonId, { name: values.name });
      }
      setSeasonEditor(null);
      bumpLibraryVersion();
    } catch (cause) {
      setSeasonError(
        cause instanceof DuplicateSeasonError ? cause.message : toErrorMessage(cause)
      );
    } finally {
      setBusy(false);
    }
  };

  const removeSeason = async () => {
    if (!confirmDeleteSeason) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteSeason(db, confirmDeleteSeason);
      setConfirmDeleteSeason(null);
      setSeasonEditor(null);
      bumpLibraryVersion();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const deleteSeries = async () => {
    if (!item) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteMediaItem(db, item.id);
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
        item ? (
          <MediaHeaderActions
            canRefreshTmdb={Boolean(item.tmdbId)}
            refreshing={refreshingMetadata}
            onRefreshTmdb={refreshFromTmdb}
            onDelete={() => setConfirmDelete(true)}
            refreshLabel="Atualizar metadados da série"
            deleteLabel="Remover série da biblioteca"
          />
        ) : undefined
      }
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading && !data ? (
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

        {item && item.mediaType !== 'series' ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Este título é um filme"
            message="Abra o registro do filme para alterar status ou remover da biblioteca."
            actionLabel="Abrir filme"
            onActionPress={() =>
              router.replace({ pathname: '/movie/[id]', params: { id: String(item.id) } })
            }
          />
        ) : null}

        {item && item.mediaType === 'series' && progress ? (
          <>
            <SeriesHeroHeader
              item={item}
              episodeAverageRating={item.episodeAverageRating}
              ratedEpisodeCount={item.ratedEpisodeCount}
              busy={busy}
              ratingLocked={ratingLocked}
              onChangeStatus={() => setStatusOpen(true)}
              onOpenRating={openRating}
              onShare={canShare ? () => setShareOpen(true) : undefined}
            />

            <SeriesProgressCard
              progress={progress}
              regularSeasonCount={regularSeasons.length}
              seasonCount={seasons.length}
              airedUnwatched={airedUnwatched}
              nextEpisodeRecord={nextEpisodeRecord}
              busy={busy}
              refreshingMetadata={refreshingMetadata}
              canRefreshTmdb={Boolean(item.tmdbId)}
              completionSuggested={completionSuggested}
              onMarkNext={markNext}
              onRefreshTmdb={refreshFromTmdb}
              onComplete={() => void changeStatus('COMPLETED')}
            />

            {rewatchActive || canStartRewatch || item.rewatchCount >= 1 ? (
              <View
                style={[
                  styles.infoCard,
                  { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <AppText variant="subtitle">Reassistir</AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {rewatchCountLabel(item.rewatchCount)}
                  </AppText>
                </View>
                <View style={styles.rewatchActions}>
                  {canStartRewatch ? (
                    <Button
                      label="Reassistir série"
                      icon="repeat"
                      variant="secondary"
                      size="sm"
                      onPress={startRewatch}
                      disabled={busy}
                      loading={busy}
                      accessibilityHint="Desmarca os episódios regulares e inicia um novo ciclo"
                    />
                  ) : null}
                  {rewatchActive ? (
                    <Button
                      label="Cancelar rewatch"
                      icon="close-circle-outline"
                      variant="ghost"
                      size="sm"
                      onPress={() => setConfirmCancelRewatch(true)}
                      disabled={busy}
                      accessibilityHint="Restaura os episódios e volta a série para Concluído"
                    />
                  ) : null}
                  {item.rewatchCount >= 1 ? (
                    <Button
                      label="Desfazer conclusão"
                      icon="remove-circle-outline"
                      variant="ghost"
                      size="sm"
                      onPress={() => setConfirmDecrementRewatch(true)}
                      disabled={busy}
                      accessibilityHint="Diminui em um o contador de ciclos reassistidos"
                    />
                  ) : null}
                </View>
              </View>
            ) : null}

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

            {item.overview ? (
              <View style={styles.block}>
                <AppText variant="subtitle">Sinopse</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {item.overview}
                </AppText>
              </View>
            ) : null}

            <WatchProvidersSection providers={item.watchProviders} loading={providersLoading} />

            {item.genres.length > 0 ? (
              <View style={styles.block}>
                <AppText variant="subtitle">Gêneros</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {item.genres.join(' · ')}
                </AppText>
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <AppText variant="subtitle">Temporadas</AppText>
                {item.isManual ? (
                  <Button
                    label="Adicionar"
                    icon="add"
                    variant="ghost"
                    size="sm"
                    onPress={openAddSeason}
                  />
                ) : null}
              </View>

              {seasons.length === 0 ? (
                <EmptyState
                  icon="list-outline"
                  title="Nenhuma temporada cadastrada"
                  message={
                    item.isManual
                      ? 'Adicione uma temporada para começar a acompanhar episódios.'
                      : 'Atualize os metadados do TMDB para importar as temporadas.'
                  }
                  actionLabel={item.isManual ? 'Adicionar temporada' : undefined}
                  onActionPress={item.isManual ? openAddSeason : undefined}
                  compact
                />
              ) : (
                <View style={styles.seasonList}>
                  {orderedSeasons.map((season) => (
                    <SeasonListItem
                      key={season.id}
                      season={season}
                      isManual={item.isManual}
                      busy={busy}
                      onOpen={() =>
                        router.push({
                          pathname: '/series/[id]/season/[seasonId]',
                          params: {
                            id: String(item.id),
                            seasonId: String(season.id),
                          },
                        })
                      }
                      onToggleWatched={(watched) => toggleSeason(season.id, watched)}
                      onEdit={() => openEditSeason(season)}
                    />
                  ))}
                </View>
              )}
            </View>

            <View
              style={[
                styles.infoCard,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
              ]}
            >
              <InfoRow label="Adicionado" value={formatDate(item.dateAdded)} />
              <InfoRow label="Status atual" value={STATUS_LABELS[item.status]} />
              <InfoRow
                label="Metadados"
                value={item.metadataUpdatedAt ? formatDate(item.metadataUpdatedAt) : 'Nunca'}
              />
              <InfoRow label="Origem" value={item.isManual ? 'Cadastro manual' : 'TMDB'} />
            </View>
          </>
        ) : null}
      </ScrollView>

      <StatusPicker
        visible={statusOpen}
        current={item?.status ?? 'PLANNED'}
        onClose={() => setStatusOpen(false)}
        onSelect={(status) => {
          setStatusOpen(false);
          void changeStatus(status);
        }}
      />

      {item && ratingOpen ? (
        <MediaRatingSheet
          key={`review-${item.id}-${item.updatedAt}`}
          visible
          mediaType="series"
          title="Avaliar série"
          initialRating={item.userRating}
          initialNotes={item.notes}
          episodeAverageRating={item.episodeAverageRating}
          ratedEpisodeCount={item.ratedEpisodeCount}
          onClose={() => setRatingOpen(false)}
          onSave={saveReview}
        />
      ) : null}

      {item && shareOpen ? (
        <ShareReviewSheet
          data={{
            kind: 'series',
            title: item.title,
            subtitle: item.releaseYear ? String(item.releaseYear) : null,
            posterPath: item.posterPath,
            rating: item.userRating,
            notes: item.notes,
            rewatchCount: item.rewatchCount,
            rewatchActive: item.status === 'REWATCHING',
          }}
          onClose={() => setShareOpen(false)}
        />
      ) : null}

      {seasonEditor ? (
        <SeasonFormSheet
          key={`${seasonEditor.mode}:${seasonEditor.seasonId ?? 'new'}`}
          mode={seasonEditor.mode}
          initialName={seasonEditor.name}
          initialSeasonNumber={seasonEditor.seasonNumber}
          busy={busy}
          error={seasonError}
          onSubmit={saveSeason}
          onClose={() => {
            setSeasonEditor(null);
            setSeasonError(null);
          }}
          onInputChange={() => setSeasonError(null)}
          onRequestDelete={
            seasonEditor.mode === 'edit'
              ? () => {
                  if (!seasonEditor.seasonId) return;
                  setConfirmDeleteSeason(seasonEditor.seasonId);
                  setSeasonEditor(null);
                }
              : undefined
          }
        />
      ) : null}

      <ConfirmDialog
        visible={confirmDelete}
        title="Remover série da biblioteca?"
        message={`“${item?.title ?? 'Esta série'}” e todo o histórico de temporadas e episódios serão removidos deste dispositivo. Esta ação não pode ser desfeita.`}
        confirmLabel="Remover"
        destructive
        loading={deleting}
        onCancel={() => {
          if (!deleting) setConfirmDelete(false);
        }}
        onConfirm={deleteSeries}
      />

      <ConfirmDialog
        visible={confirmDeleteSeason !== null}
        title="Excluir temporada?"
        message={
          seasonToDelete
            ? `“${seasonToDelete.name ?? `Temporada ${seasonToDelete.seasonNumber}`}” e todos os seus episódios serão removidos, incluindo os que você marcou como assistidos.`
            : 'A temporada e todos os seus episódios serão removidos.'
        }
        confirmLabel="Excluir"
        destructive
        loading={busy}
        onCancel={() => {
          if (!busy) setConfirmDeleteSeason(null);
        }}
        onConfirm={removeSeason}
      />

      <ConfirmDialog
        visible={confirmCancelRewatch}
        title="Cancelar reassistida?"
        message="Todos os episódios regulares serão marcados como assistidos novamente e a série voltará para Concluído. Nenhum ciclo será somado ao contador."
        confirmLabel="Cancelar rewatch"
        cancelLabel="Continuar"
        loading={busy}
        onCancel={() => {
          if (!busy) setConfirmCancelRewatch(false);
        }}
        onConfirm={cancelRewatch}
      />

      <ConfirmDialog
        visible={confirmDecrementRewatch}
        title="Desfazer uma reassistida?"
        message={`O contador de ciclos passará de ${item?.rewatchCount ?? 0} para ${Math.max(
          (item?.rewatchCount ?? 0) - 1,
          0
        )}. Episódios, notas e histórico não serão alterados.`}
        confirmLabel="Desfazer"
        destructive
        loading={busy}
        onCancel={() => {
          if (!busy) setConfirmDecrementRewatch(false);
        }}
        onConfirm={undoRewatchCycle}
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
  infoBox: {
    borderRadius: 12,
    padding: 12,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
  block: {
    gap: 6,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  seasonList: {
    gap: 10,
  },
  rewatchActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  infoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
});
