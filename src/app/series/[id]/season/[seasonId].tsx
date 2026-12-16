import React, { useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { getMediaItem } from '@/database/repositories/mediaRepository';
import {
  DuplicateEpisodeError,
  addEpisode,
  deleteEpisode,
  getSeasonById,
  getSeasonEpisodes,
  setEpisodeWatched,
  setPreviousEpisodesWatched,
  setSeasonWatched,
  updateEpisode,
} from '@/database/repositories/seriesRepository';
import { parseBrDateToIsoDate } from '@/utils/date';
import { useAsyncData, toErrorMessage, useRefreshControl } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Input } from '@/components/ui/Input';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Badge } from '@/components/ui/StatusBadge';
import { EpisodeListItem } from '@/components/media/EpisodeListItem';
import {
  EpisodeDetailSheet,
  type EpisodeDetailPatch,
} from '@/components/media/EpisodeDetailSheet';
import type { Episode } from '@/types/models';

interface EpisodeDraft {
  episodeNumber: string;
  name: string;
  airDate: string;
}

export default function SeasonScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string; seasonId?: string; episodeId?: string }>();
  const seriesId = Number(params.id ?? '');
  const seasonId = Number(params.seasonId ?? '');
  const requestedEpisodeId = Number(params.episodeId ?? '');
  const validIds =
    Number.isInteger(seriesId) && seriesId > 0 && Number.isInteger(seasonId) && seasonId > 0;

  const { data, loading, refreshing, error, refresh } = useAsyncData(
    async () => {
      if (!validIds) throw new Error('Temporada inválida.');
      const [item, season] = await Promise.all([
        getMediaItem(db, seriesId),
        getSeasonById(db, seasonId),
      ]);
      if (!item) throw new Error('A série não está mais na sua biblioteca.');
      if (!season || season.mediaItemId !== item.id) {
        throw new Error('Esta temporada não pertence à série informada.');
      }
      const episodes = await getSeasonEpisodes(db, seasonId);
      return { item, season, episodes };
    },
    [db, seriesId, seasonId, validIds]
  );

  const item = data?.item;
  const season = data?.season;
  const episodes = data?.episodes ?? [];

  const [busy, setBusy] = useState(false);
  const [pendingEpisodeId, setPendingEpisodeId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const [editor, setEditor] = useState<EpisodeDraft | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [detailEpisodeId, setDetailEpisodeId] = useState<number | null>(null);
  const [requestedDismissed, setRequestedDismissed] = useState(false);
  const [confirmDeleteEpisode, setConfirmDeleteEpisode] = useState<number | null>(null);
  const [confirmMarkPrevious, setConfirmMarkPrevious] = useState<number | null>(null);

  const requestedEpisode =
    !requestedDismissed &&
    Number.isInteger(requestedEpisodeId) &&
    requestedEpisodeId > 0
      ? episodes.find((episode) => episode.id === requestedEpisodeId) ?? null
      : null;
  const activeEpisodeId = detailEpisodeId ?? requestedEpisode?.id ?? null;

  const watchedCount = episodes.filter((episode) => episode.watched).length;
  const allWatched = episodes.length > 0 && watchedCount === episodes.length;
  const percent = episodes.length > 0 ? (watchedCount / episodes.length) * 100 : 0;
  const firstUnwatched = episodes.find((episode) => !episode.watched) ?? null;
  const nextEpisodeNumber =
    episodes.length > 0 ? Math.max(...episodes.map((episode) => episode.episodeNumber)) + 1 : 1;

  const refreshControl = useRefreshControl(refreshing, refresh);

  const notifyRewatchCompleted = () => {
    Alert.alert(
      'Ciclo de reassistida concluído',
      'Você terminou mais uma vez esta série. Quer atualizar sua nota ou resenha?',
      [
        { text: 'Agora não', style: 'cancel' },
        {
          text: 'Abrir série',
          onPress: () =>
            router.push({ pathname: '/series/[id]', params: { id: String(seriesId) } }),
        },
      ]
    );
  };

  const toggleEpisode = async (episode: Episode) => {
    if (pendingEpisodeId !== null) return;
    setPendingEpisodeId(episode.id);
    setActionError(null);
    setActionInfo(null);
    try {
      const result = await setEpisodeWatched(db, episode.id, !episode.watched);
      bumpLibraryVersion();
      if (result.rewatchCompleted) notifyRewatchCompleted();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setPendingEpisodeId(null);
    }
  };

  const toggleSeason = async () => {
    if (!season) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const result = await setSeasonWatched(db, season.id, !allWatched);
      bumpLibraryVersion();
      if (result.rewatchCompleted) notifyRewatchCompleted();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const markPrevious = async () => {
    if (!season || confirmMarkPrevious === null) return;
    setBusy(true);
    setActionError(null);
    setActionInfo(null);
    try {
      const changes = await setPreviousEpisodesWatched(
        db,
        seriesId,
        season.seasonNumber,
        confirmMarkPrevious,
        true
      );
      setConfirmMarkPrevious(null);
      if (changes === 0) {
        setActionInfo('Todos os episódios anteriores já estavam assistidos.');
      }
      bumpLibraryVersion();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const openAddEpisode = () => {
    setEditorError(null);
    setEditor({
      episodeNumber: String(nextEpisodeNumber),
      name: '',
      airDate: '',
    });
  };

  const saveEpisode = async () => {
    if (!editor || !season || !item) return;
    const episodeNumber = Number(editor.episodeNumber);
    if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
      setEditorError('Informe um número de episódio maior ou igual a 1.');
      return;
    }
    const airDateInput = editor.airDate.trim();
    const airDate = airDateInput ? parseBrDateToIsoDate(airDateInput) : null;
    if (airDateInput && !airDate) {
      setEditorError('Use o formato DD/MM/AAAA para a data de exibição.');
      return;
    }

    setEditorError(null);
    setBusy(true);
    try {
      await addEpisode(db, season.id, {
        episodeNumber,
        name: editor.name.trim() || null,
        airDate,
      });
      setEditor(null);
      bumpLibraryVersion();
    } catch (cause) {
      if (cause instanceof DuplicateEpisodeError) {
        setEditorError(cause.message);
      } else {
        setEditorError(toErrorMessage(cause));
      }
    } finally {
      setBusy(false);
    }
  };

  const episodeDetail = episodes.find((episode) => episode.id === activeEpisodeId) ?? null;

  const closeEpisodeDetail = () => {
    setDetailEpisodeId(null);
    setRequestedDismissed(true);
  };

  const saveEpisodeDetails = async (patch: EpisodeDetailPatch) => {
    if (!episodeDetail) return;
    await updateEpisode(db, episodeDetail.id, patch);
    bumpLibraryVersion();
    closeEpisodeDetail();
  };

  const toggleEpisodeFromDetail = async (watchedAt?: string) => {
    if (!episodeDetail) return;
    const result = await setEpisodeWatched(
      db,
      episodeDetail.id,
      !episodeDetail.watched,
      watchedAt
    );
    bumpLibraryVersion();
    if (result.rewatchCompleted) notifyRewatchCompleted();
  };

  const removeEpisode = async () => {
    if (confirmDeleteEpisode === null) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteEpisode(db, confirmDeleteEpisode);
      setConfirmDeleteEpisode(null);
      setEditor(null);
      bumpLibraryVersion();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const episodeToDelete = episodes.find((episode) => episode.id === confirmDeleteEpisode) ?? null;
  const isManual = item?.isManual === true;

  return (
    <DetailScreen
      onBack={() => router.back()}
      headerRight={
        isManual ? (
          <Button
            label="Adicionar"
            variant="ghost"
            size="sm"
            onPress={openAddEpisode}
            disabled={busy}
          />
        ) : undefined
      }
    >
      <FlatList
        data={episodes}
        keyExtractor={(episode) => String(episode.id)}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            {loading && !data ? (
              <View style={styles.skeletons}>
                <Skeleton width="55%" height={20} />
                <Skeleton width="100%" height={60} radius={12} />
                <Skeleton width="100%" height={44} radius={12} />
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorWrapper}>
                <ErrorState message={error} onRetry={refresh} />
                <Button label="Voltar" variant="secondary" onPress={() => router.back()} />
              </View>
            ) : null}

            {item && season ? (
              <>
                <View style={styles.seriesRow}>
                  <Poster
                    posterPath={item.posterPath}
                    title={item.title}
                    width={48}
                    height={70}
                    radius={8}
                    size="w185"
                  />
                  <View style={styles.seriesText}>
                    <AppText variant="bodyStrong" numberOfLines={2}>
                      {item.title}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {season.name ?? `Temporada ${season.seasonNumber}`} ·{' '}
                      {season.seasonNumber === 0 ? 'Especiais' : `Temporada ${season.seasonNumber}`}
                    </AppText>
                  </View>
                  <Badge label={isManual ? 'Manual' : 'TMDB'} />
                </View>

                <View
                  style={[
                    styles.progressCard,
                    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                  ]}
                >
                  <View style={styles.progressHeader}>
                    <AppText variant="subtitle">
                      {watchedCount} de {episodes.length}{' '}
                      {episodes.length === 1 ? 'episódio' : 'episódios'}
                    </AppText>
                    <AppText variant="bodyStrong" color={theme.colors.accent}>
                      {Math.round(percent)}%
                    </AppText>
                  </View>
                  <ProgressBar value={percent} accessibilityLabel="Progresso da temporada" />
                  <View style={styles.actions}>
                    <Button
                      label={allWatched ? 'Desmarcar temporada' : 'Marcar temporada'}
                      icon={allWatched ? 'close-circle-outline' : 'checkmark-done'}
                      size="sm"
                      variant="secondary"
                      onPress={toggleSeason}
                      loading={busy}
                      disabled={episodes.length === 0}
                    />
                    <Button
                      label="Marcar anteriores"
                      icon="play-back-outline"
                      size="sm"
                      variant="ghost"
                      disabled={firstUnwatched === null || busy || season.seasonNumber === 0}
                      onPress={() => {
                        if (firstUnwatched) setConfirmMarkPrevious(firstUnwatched.episodeNumber);
                      }}
                    />
                    {isManual ? (
                      <Button
                        label="Novo episódio"
                        icon="add"
                        size="sm"
                        variant="secondary"
                        onPress={openAddEpisode}
                        disabled={busy}
                      />
                    ) : null}
                  </View>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    “Marcar anteriores” marca todos os episódios antes do primeiro episódio
                    pendente, inclusive de temporadas anteriores.
                  </AppText>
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

                {!isManual && episodes.length > 0 ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    Episódios vêm do TMDB. Atualize os metadados na tela da série para buscar
                    novidades.
                  </AppText>
                ) : null}
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading && !data ? undefined : item && season ? (
            <EmptyState
              icon="list-outline"
              title="Nenhum episódio nesta temporada"
              message={
                isManual
                  ? 'Adicione episódios manualmente para acompanhar seu progresso.'
                  : 'Atualize os metadados do TMDB na tela da série para importar os episódios.'
              }
              actionLabel={isManual ? 'Adicionar episódio' : undefined}
              onActionPress={isManual ? openAddEpisode : undefined}
            />
          ) : undefined
        }
        renderItem={({ item: episode }) => (
          <EpisodeListItem
            episode={episode}
            pending={pendingEpisodeId === episode.id}
            disabled={busy}
            onPress={() => setDetailEpisodeId(episode.id)}
            onToggleWatched={() => toggleEpisode(episode)}
          />
        )}
      />

      <ModalSheet
        visible={editor !== null}
        title="Adicionar episódio"
        onClose={() => {
          if (busy) return;
          setEditor(null);
          setEditorError(null);
        }}
        footer={
          <View style={styles.modalFooter}>
            <Button
              label="Adicionar episódio"
              icon="save-outline"
              onPress={saveEpisode}
              loading={busy}
              fullWidth
            />
          </View>
        }
      >
        <Input
          label="Número do episódio"
          required
          value={editor?.episodeNumber ?? ''}
          onChangeText={(episodeNumber) =>
            setEditor((current) => (current ? { ...current, episodeNumber } : current))
          }
          keyboardType="number-pad"
        />
        <Input
          label="Nome do episódio"
          value={editor?.name ?? ''}
          onChangeText={(name) => setEditor((current) => (current ? { ...current, name } : current))}
          placeholder="Opcional"
        />
        <Input
          label="Data de exibição"
          value={editor?.airDate ?? ''}
          onChangeText={(airDate) =>
            setEditor((current) => (current ? { ...current, airDate } : current))
          }
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          maxLength={10}
          helper="Opcional. Episódios futuros aparecem como estreia."
          error={editorError}
        />
      </ModalSheet>

      {episodeDetail && season && item ? (
        <EpisodeDetailSheet
          key={episodeDetail.id}
          episode={episodeDetail}
          mediaItemId={item.id}
          seasonNumber={season.seasonNumber}
          seriesTitle={item.title}
          seriesPosterPath={item.posterPath}
          isManual={isManual}
          onClose={closeEpisodeDetail}
          onToggleWatched={toggleEpisodeFromDetail}
          onSave={saveEpisodeDetails}
          onRequestDelete={() => {
            setConfirmDeleteEpisode(episodeDetail.id);
            closeEpisodeDetail();
          }}
        />
      ) : null}

      <ConfirmDialog
        visible={confirmDeleteEpisode !== null}
        title="Excluir episódio?"
        message={
          episodeToDelete
            ? `E${episodeToDelete.episodeNumber}${
                episodeToDelete.name ? ` — ${episodeToDelete.name}` : ''
              } será removido, incluindo o registro de que foi assistido.`
            : 'O episódio será removido.'
        }
        confirmLabel="Excluir"
        destructive
        loading={busy}
        onCancel={() => {
          if (!busy) setConfirmDeleteEpisode(null);
        }}
        onConfirm={removeEpisode}
      />

      <ConfirmDialog
        visible={confirmMarkPrevious !== null}
        title="Marcar episódios anteriores?"
        message={`Todos os episódios antes de E${confirmMarkPrevious ?? ''} serão marcados como assistidos, inclusive de temporadas anteriores.`}
        confirmLabel="Marcar anteriores"
        loading={busy}
        onCancel={() => {
          if (!busy) setConfirmMarkPrevious(null);
        }}
        onConfirm={markPrevious}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  separator: {
    height: 8,
  },
  header: {
    gap: 14,
    marginBottom: 14,
  },
  skeletons: {
    gap: 10,
  },
  errorWrapper: {
    gap: 12,
  },
  seriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  seriesText: {
    flex: 1,
    gap: 2,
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
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  infoBox: {
    borderRadius: 12,
    padding: 12,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
  modalFooter: {
    gap: 8,
  },
});
