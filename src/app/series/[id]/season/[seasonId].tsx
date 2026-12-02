import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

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
import {
  formatBrDateInput,
  formatShortDate,
  isEpisodeAired,
  parseBrDateToIsoDate,
} from '@/utils/date';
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
import type { Episode } from '@/types/models';

interface EpisodeEditorState {
  mode: 'add' | 'edit';
  episodeId: number | null;
  episodeNumber: string;
  name: string;
  airDate: string;
}

export default function SeasonScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string; seasonId?: string }>();
  const seriesId = Number(params.id ?? '');
  const seasonId = Number(params.seasonId ?? '');
  const validIds =
    Number.isInteger(seriesId) && seriesId > 0 && Number.isInteger(seasonId) && seasonId > 0;

  const { data, loading, error, refresh } = useAsyncData(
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
  const [editor, setEditor] = useState<EpisodeEditorState | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [confirmDeleteEpisode, setConfirmDeleteEpisode] = useState<number | null>(null);
  const [confirmMarkPrevious, setConfirmMarkPrevious] = useState<number | null>(null);

  const watchedCount = episodes.filter((episode) => episode.watched).length;
  const allWatched = episodes.length > 0 && watchedCount === episodes.length;
  const percent = episodes.length > 0 ? (watchedCount / episodes.length) * 100 : 0;
  const firstUnwatched = episodes.find((episode) => !episode.watched) ?? null;
  const nextEpisodeNumber =
    episodes.length > 0 ? Math.max(...episodes.map((episode) => episode.episodeNumber)) + 1 : 1;

  const refreshControl = useRefreshControl(loading && data !== null, refresh);

  const toggleEpisode = async (episode: Episode) => {
    if (pendingEpisodeId !== null) return;
    setPendingEpisodeId(episode.id);
    setActionError(null);
    setActionInfo(null);
    try {
      await setEpisodeWatched(db, episode.id, !episode.watched);
      bumpLibraryVersion();
      refresh();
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
      await setSeasonWatched(db, season.id, !allWatched);
      bumpLibraryVersion();
      refresh();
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
      refresh();
    } catch (cause) {
      setActionError(toErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const openAddEpisode = () => {
    setEditorError(null);
    setEditor({
      mode: 'add',
      episodeId: null,
      episodeNumber: String(nextEpisodeNumber),
      name: '',
      airDate: '',
    });
  };

  const openEditEpisode = (episode: Episode) => {
    setEditorError(null);
    setEditor({
      mode: 'edit',
      episodeId: episode.id,
      episodeNumber: String(episode.episodeNumber),
      name: episode.name ?? '',
      airDate: formatBrDateInput(episode.airDate),
    });
  };

  const saveEpisode = async () => {
    if (!editor || !season || !item) return;
    const episodeNumber = Number(editor.episodeNumber);
    if (editor.mode === 'add') {
      if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
        setEditorError('Informe um número de episódio maior ou igual a 1.');
        return;
      }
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
      if (editor.mode === 'add') {
        await addEpisode(db, season.id, {
          episodeNumber,
          name: editor.name.trim() || null,
          airDate,
        });
      } else if (editor.episodeId) {
        await updateEpisode(db, editor.episodeId, {
          name: editor.name.trim() || null,
          airDate,
        });
      }
      setEditor(null);
      bumpLibraryVersion();
      refresh();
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

  const removeEpisode = async () => {
    if (confirmDeleteEpisode === null) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteEpisode(db, confirmDeleteEpisode);
      setConfirmDeleteEpisode(null);
      setEditor(null);
      bumpLibraryVersion();
      refresh();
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
      title={season?.name ?? `Temporada ${season?.seasonNumber ?? ''}`}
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
                      disabled={firstUnwatched === null || busy}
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
        renderItem={({ item: episode }) => {
          const aired = isEpisodeAired(episode);
          const pending = pendingEpisodeId === episode.id;
          return (
            <View
              style={[
                styles.episodeRow,
                {
                  backgroundColor: episode.watched
                    ? theme.colors.successSoft
                    : theme.colors.surface,
                  borderColor: episode.watched ? theme.colors.success : theme.colors.border,
                },
              ]}
            >
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: episode.watched, busy: pending }}
                accessibilityLabel={`Episódio ${episode.episodeNumber}${
                  episode.name ? `, ${episode.name}` : ''
                }${episode.watched ? ', assistido' : ', não assistido'}`}
                onPress={() => toggleEpisode(episode)}
                disabled={pending || busy}
                style={({ pressed }) => [styles.episodeMain, { opacity: pressed ? 0.75 : 1 }]}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: episode.watched
                        ? theme.colors.success
                        : 'transparent',
                      borderColor: episode.watched
                        ? theme.colors.success
                        : theme.colors.borderStrong,
                    },
                  ]}
                >
                  {episode.watched ? (
                    <Ionicons name="checkmark" size={15} color={theme.colors.background} />
                  ) : null}
                </View>
                <View style={styles.episodeText}>
                  <AppText
                    variant="bodyStrong"
                    color={episode.watched ? theme.colors.textSecondary : theme.colors.text}
                    numberOfLines={2}
                  >
                    E{episode.episodeNumber}
                    {episode.name ? ` · ${episode.name}` : ''}
                  </AppText>
                  <View style={styles.episodeMeta}>
                    {episode.airDate ? (
                      <AppText variant="caption" color={theme.colors.textMuted}>
                        {aired ? 'Exibido em ' : 'Estreia em '}
                        {formatShortDate(episode.airDate)}
                      </AppText>
                    ) : (
                      <AppText variant="caption" color={theme.colors.textMuted}>
                        Data de exibição desconhecida
                      </AppText>
                    )}
                    {!aired ? <Badge label="Futuro" /> : null}
                    {episode.watched && episode.watchedAt ? (
                      <AppText variant="caption" color={theme.colors.textMuted}>
                        Visto em {formatShortDate(episode.watchedAt)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </Pressable>
              {isManual ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar episódio ${episode.episodeNumber}`}
                  onPress={() => openEditEpisode(episode)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.editButton, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Ionicons name="pencil-outline" size={17} color={theme.colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />

      <ModalSheet
        visible={editor !== null}
        title={editor?.mode === 'add' ? 'Adicionar episódio' : 'Editar episódio'}
        onClose={() => {
          if (busy) return;
          setEditor(null);
          setEditorError(null);
        }}
        footer={
          <View style={styles.modalFooter}>
            <Button
              label={editor?.mode === 'add' ? 'Adicionar episódio' : 'Salvar alterações'}
              icon="save-outline"
              onPress={saveEpisode}
              loading={busy}
              fullWidth
            />
            {editor?.mode === 'edit' && editor.episodeId ? (
              <Button
                label="Excluir episódio"
                icon="trash-outline"
                variant="danger"
                size="sm"
                onPress={() => {
                  if (!editor.episodeId) return;
                  setConfirmDeleteEpisode(editor.episodeId);
                  setEditor(null);
                }}
                fullWidth
              />
            ) : null}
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
          editable={editor?.mode === 'add'}
          helper={editor?.mode === 'edit' ? 'O número não pode ser alterado.' : undefined}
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
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  episodeMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeText: {
    flex: 1,
    gap: 3,
  },
  episodeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  editButton: {
    width: 40,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooter: {
    gap: 8,
  },
});
