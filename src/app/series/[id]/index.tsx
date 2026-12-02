import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  deleteMediaItem,
  getMediaItemWithProgress,
  updateMediaStatus,
} from '@/database/repositories/mediaRepository';
import {
  addSeason,
  deleteSeason,
  getSeasonsWithProgress,
  getSeriesEpisodes,
  refreshSeriesMetadata,
  setEpisodeWatched,
  setSeasonWatched,
  updateSeason,
} from '@/database/repositories/seriesRepository';
import { isEpisodeAired, formatDate, formatShortDate } from '@/utils/date';
import {
  computeSeriesProgress,
  suggestSeriesCompletion,
} from '@/features/series/domain/progress';
import { productionStatusLabel, STATUS_LABELS } from '@/features/library/domain/status';
import { toGeneratedSeasonsFromBundle } from '@/features/media/domain/tmdbImport';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { describeTmdbError } from '@/services/tmdb/client';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { Poster } from '@/components/ui/Poster';
import { AppText } from '@/components/ui/AppText';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { StatusPicker } from '@/components/forms/StatusPicker';
import { InfoRow } from '@/components/ui/InfoRow';
import type { LibraryStatus } from '@/types/models';

interface SeasonEditorState {
  mode: 'add' | 'edit';
  seasonId: number | null;
  name: string;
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
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteSeason, setConfirmDeleteSeason] = useState<number | null>(null);
  const [seasonEditor, setSeasonEditor] = useState<SeasonEditorState | null>(null);
  const [seasonError, setSeasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshingMetadata, setRefreshingMetadata] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);

  const item = data?.item;
  const progress = data?.progress;
  const episodes = useMemo(() => data?.episodes ?? [], [data]);
  const seasons = useMemo(() => data?.seasons ?? [], [data]);
  const nextSeasonNumber = useMemo(
    () => seasons.reduce((max, season) => Math.max(max, season.seasonNumber), 0) + 1,
    [seasons]
  );

  const airedUnwatched = useMemo(
    () => episodes.filter((episode) => !episode.watched && isEpisodeAired(episode)).length,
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
      refresh();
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
    try {
      await setEpisodeWatched(db, nextEpisodeRecord.id, true);
      bumpLibraryVersion();
      refresh();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const toggleSeason = async (seasonId: number, watched: boolean) => {
    setBusy(true);
    setActionError(null);
    try {
      await setSeasonWatched(db, seasonId, watched);
      bumpLibraryVersion();
      refresh();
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
      const seasonsToApply = toGeneratedSeasonsFromBundle(bundle);
      await refreshSeriesMetadata(db, item.id, {
        title: bundle.media.title,
        originalTitle: bundle.media.originalTitle,
        overview: bundle.media.overview,
        posterPath: bundle.media.posterPath,
        releaseYear: bundle.media.releaseYear,
        genres: bundle.media.genres,
        runtime: bundle.media.runtime,
        productionStatus: bundle.media.productionStatus,
        totalSeasons: seasonsToApply.length || bundle.media.totalSeasons,
        seasons: seasonsToApply,
      });
      bumpLibraryVersion();
      refresh();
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

  const saveSeason = async () => {
    if (!item || !seasonEditor) return;
    const name = seasonEditor.name.trim();
    if (!name) {
      setSeasonError('Informe um nome para a temporada.');
      return;
    }
    setSeasonError(null);
    setBusy(true);
    try {
      if (seasonEditor.mode === 'add') {
        await addSeason(db, item.id, { name });
      } else if (seasonEditor.seasonId) {
        await updateSeason(db, seasonEditor.seasonId, { name });
      }
      setSeasonEditor(null);
      bumpLibraryVersion();
      refresh();
    } catch (cause) {
      setSeasonError(toErrorMessage(cause));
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
      refresh();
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
      title={item?.title ?? 'Série'}
      headerRight={
        item ? (
          <View style={styles.headerActions}>
            {item.tmdbId ? (
              <IconButton
                icon="refresh"
                accessibilityLabel="Atualizar metadados do TMDB"
                onPress={refreshFromTmdb}
                disabled={refreshingMetadata}
              />
            ) : null}
            <IconButton
              icon="trash-outline"
              accessibilityLabel="Remover série da biblioteca"
              onPress={() => setConfirmDelete(true)}
            />
          </View>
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
            <View style={styles.hero}>
              <Poster
                posterPath={item.posterPath}
                title={item.title}
                width={130}
                height={195}
                radius={14}
              />
              <View style={styles.heroText}>
                <AppText variant="title" numberOfLines={4}>
                  {item.title}
                </AppText>
                {item.originalTitle && item.originalTitle !== item.title ? (
                  <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
                    {item.originalTitle}
                  </AppText>
                ) : null}
                <View style={styles.metaRow}>
                  <Badge label="Série" />
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {item.releaseYear ?? 'Ano desconhecido'}
                  </AppText>
                </View>
                {productionStatusLabel(item.productionStatus) ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {productionStatusLabel(item.productionStatus)}
                  </AppText>
                ) : null}
                <View style={styles.statusRow}>
                  <StatusBadge status={item.status} />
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

            <View
              style={[
                styles.progressCard,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
              ]}
            >
              <View style={styles.progressHeader}>
                <AppText variant="subtitle">Progresso</AppText>
                <AppText variant="bodyStrong" color={theme.colors.accent}>
                  {Math.round(progress.percent)}%
                </AppText>
              </View>
              <ProgressBar
                value={progress.percent}
                accessibilityLabel="Progresso da série"
              />
              <AppText variant="caption" color={theme.colors.textMuted}>
                {progress.watchedEpisodes} de {progress.totalEpisodes}{' '}
                {progress.totalEpisodes === 1 ? 'episódio' : 'episódios'} ·{' '}
                {seasons.length} {seasons.length === 1 ? 'temporada' : 'temporadas'}
              </AppText>

              {progress.totalEpisodes === 0 ? (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Nenhum episódio cadastrado ainda.
                </AppText>
              ) : nextEpisode ? (
                <View style={styles.nextRow}>
                  <View style={styles.nextText}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {nextEpisode.isFuture ? 'Próxima estreia' : 'Próximo episódio'} · T
                      {nextEpisode.seasonNumber} E{nextEpisode.episodeNumber}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                      {nextEpisode.name ?? 'Sem título'}
                      {nextEpisode.airDate
                        ? ` · ${nextEpisode.isFuture ? 'Estreia em ' : ''}${formatShortDate(nextEpisode.airDate)}`
                        : ''}
                    </AppText>
                  </View>
                </View>
              ) : (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Todos os episódios cadastrados foram assistidos.
                </AppText>
              )}

              {airedUnwatched === 0 && progress.totalEpisodes > 0 ? (
                <View style={[styles.badgeLine, { backgroundColor: theme.colors.successSoft }]}>
                  <Ionicons name="checkmark-circle" size={15} color={theme.colors.success} />
                  <AppText variant="caption" color={theme.colors.success}>
                    Em dia com os episódios já exibidos
                  </AppText>
                </View>
              ) : (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {airedUnwatched}{' '}
                  {airedUnwatched === 1
                    ? 'episódio exibido pendente'
                    : 'episódios exibidos pendentes'}
                </AppText>
              )}

              <View style={styles.progressActions}>
                {nextEpisode && !nextEpisode.isFuture && nextEpisodeRecord ? (
                  <Button
                    label="Marcar próximo episódio"
                    icon="checkmark"
                    size="sm"
                    onPress={markNext}
                    loading={busy}
                  />
                ) : null}
                {item.tmdbId ? (
                  <Button
                    label="Atualizar do TMDB"
                    icon="refresh-outline"
                    variant="secondary"
                    size="sm"
                    onPress={refreshFromTmdb}
                    loading={refreshingMetadata}
                  />
                ) : null}
              </View>
            </View>

            {completionSuggested ? (
              <View style={[styles.suggestion, { backgroundColor: theme.colors.accentSoft }]}>
                <AppText variant="bodyStrong" color={theme.colors.accent}>
                  Você assistiu tudo desta série
                </AppText>
                <AppText variant="caption" color={theme.colors.textSecondary}>
                  A produção está encerrada. Quer marcar como concluída?
                </AppText>
                <Button
                  label="Marcar como concluída"
                  size="sm"
                  onPress={() => changeStatus('COMPLETED')}
                  loading={busy}
                />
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
                    onPress={() =>
                      setSeasonEditor({
                        mode: 'add',
                        seasonId: null,
                        name: `Temporada ${nextSeasonNumber}`,
                      })
                    }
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
                  onActionPress={
                    item.isManual
                      ? () =>
                          setSeasonEditor({
                            mode: 'add',
                            seasonId: null,
                            name: 'Temporada 1',
                          })
                      : undefined
                  }
                  compact
                />
              ) : (
                <View style={styles.seasonList}>
                  {seasons.map((season) => {
                    const allWatched =
                      season.episodeCount > 0 &&
                      season.watchedEpisodeCount === season.episodeCount;
                    const percent =
                      season.episodeCount > 0
                        ? (season.watchedEpisodeCount / season.episodeCount) * 100
                        : 0;
                    return (
                      <View
                        key={season.id}
                        style={[
                          styles.seasonCard,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Abrir ${season.name ?? `temporada ${season.seasonNumber}`}`}
                          onPress={() =>
                            router.push({
                              pathname: '/series/[id]/season/[seasonId]',
                              params: {
                                id: String(item.id),
                                seasonId: String(season.id),
                              },
                            })
                          }
                          style={({ pressed }) => [styles.seasonTop, { opacity: pressed ? 0.75 : 1 }]}
                        >
                          <View style={styles.seasonText}>
                            <AppText variant="bodyStrong" numberOfLines={1}>
                              {season.name ?? `Temporada ${season.seasonNumber}`}
                            </AppText>
                            <AppText variant="caption" color={theme.colors.textMuted}>
                              {season.watchedEpisodeCount} de {season.episodeCount}{' '}
                              {season.episodeCount === 1 ? 'episódio' : 'episódios'}
                            </AppText>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={theme.colors.textMuted}
                          />
                        </Pressable>
                        <ProgressBar
                          value={percent}
                          height={4}
                          color={allWatched ? theme.colors.success : theme.colors.accent}
                          accessibilityLabel={`Progresso de ${season.name ?? `temporada ${season.seasonNumber}`}`}
                        />
                        <View style={styles.seasonActions}>
                          <Button
                            label={allWatched ? 'Desmarcar temporada' : 'Marcar temporada'}
                            icon={allWatched ? 'close-circle-outline' : 'checkmark-done'}
                            variant="secondary"
                            size="sm"
                            onPress={() => toggleSeason(season.id, !allWatched)}
                            disabled={busy || season.episodeCount === 0}
                          />
                          {item.isManual ? (
                            <Button
                              label="Editar"
                              icon="pencil-outline"
                              variant="ghost"
                              size="sm"
                              onPress={() =>
                                setSeasonEditor({
                                  mode: 'edit',
                                  seasonId: season.id,
                                  name: season.name ?? `Temporada ${season.seasonNumber}`,
                                })
                              }
                            />
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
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

      <ModalSheet
        visible={seasonEditor !== null}
        title={seasonEditor?.mode === 'add' ? 'Adicionar temporada' : 'Editar temporada'}
        onClose={() => {
          if (busy) return;
          setSeasonEditor(null);
          setSeasonError(null);
        }}
        footer={
          <View style={styles.modalFooter}>
            {seasonEditor?.mode === 'add' ? (
              <Button
                label="Adicionar temporada"
                icon="add"
                onPress={saveSeason}
                loading={busy}
                fullWidth
              />
            ) : (
              <>
                <Button
                  label="Salvar alterações"
                  icon="save-outline"
                  onPress={saveSeason}
                  loading={busy}
                  fullWidth
                />
                <Button
                  label="Excluir temporada"
                  icon="trash-outline"
                  variant="danger"
                  size="sm"
                  onPress={() => {
                    if (!seasonEditor?.seasonId) return;
                    setConfirmDeleteSeason(seasonEditor.seasonId);
                    setSeasonEditor(null);
                  }}
                  fullWidth
                />
              </>
            )}
          </View>
        }
      >
        <Input
          label="Nome da temporada"
          required
          value={seasonEditor?.name ?? ''}
          onChangeText={(name) =>
            setSeasonEditor((current) => (current ? { ...current, name } : current))
          }
          placeholder="Ex.: Temporada 2"
          error={seasonError}
        />
        {seasonEditor?.mode === 'add' ? (
          <AppText variant="caption" color={theme.colors.textMuted}>
            Depois de criar a temporada, adicione episódios na tela dela. Você também pode usar
            temporada 0 para especiais.
          </AppText>
        ) : null}
      </ModalSheet>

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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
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
  progressCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  nextText: {
    flex: 1,
    gap: 2,
  },
  progressActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  badgeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  suggestion: {
    borderRadius: 14,
    padding: 14,
    gap: 6,
    alignItems: 'flex-start',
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
  seasonCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  seasonTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  seasonText: {
    flex: 1,
    gap: 2,
  },
  seasonActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  infoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  modalFooter: {
    gap: 8,
  },
});
