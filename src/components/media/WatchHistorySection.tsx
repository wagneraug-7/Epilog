import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  addWatchEntry,
  deleteWatchEntry,
  getEpisodeWatchHistory,
  getMediaWatchHistory,
  updateWatchEntryDate,
} from '@/database/repositories/watchHistoryRepository';
import { toErrorMessage, useAsyncData } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import {
  formatBrDateInput,
  formatDate,
  formatRelativeDate,
  nowIso,
  parseBrDateToIso,
} from '@/utils/date';
import type { WatchHistoryEntry } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';

export interface WatchHistorySectionProps {
  mediaItemId: number;
  /** `null`/omitido para filmes; obrigatório para episódios. */
  episodeId?: number | null;
}

function todayBrDate(): string {
  return formatBrDateInput(nowIso());
}

function watchCountLabel(count: number): string {
  return `Assistido ${count} ${count === 1 ? 'vez' : 'vezes'}`;
}

/**
 * Histórico de visualizações de um filme ou episódio: registra rewatches,
 * permite editar datas retroativamente e excluir entradas.
 *
 * Toda alteração dispara `bumpLibraryVersion()`, o que atualiza a seção, o
 * título e o progresso da temporada nas telas abertas.
 */
export function WatchHistorySection({
  mediaItemId,
  episodeId = null,
}: WatchHistorySectionProps) {
  const db = useDatabaseExecutor();
  const theme = useTheme();

  const { data, loading, error, refresh } = useAsyncData(
    async () =>
      episodeId !== null
        ? getEpisodeWatchHistory(db, episodeId)
        : getMediaWatchHistory(db, mediaItemId),
    [db, mediaItemId, episodeId]
  );

  const history = data ?? [];

  const [newDate, setNewDate] = useState(todayBrDate);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);
  const [pendingRemove, setPendingRemove] = useState<WatchHistoryEntry | null>(null);
  const [removing, setRemoving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const busy = adding || savingId !== null || removing;

  const add = async () => {
    const watchedAt = parseBrDateToIso(newDate);
    if (!watchedAt) {
      setFormError('Use o formato DD/MM/AAAA para a data da visualização.');
      return;
    }

    setFormError(null);
    setAdding(true);
    try {
      await addWatchEntry(db, {
        mediaItemId,
        episodeId,
        watchedAt,
      });
      setNewDate(todayBrDate());
      refresh();
      bumpLibraryVersion();
    } catch (cause) {
      setFormError(toErrorMessage(cause));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (entry: WatchHistoryEntry) => {
    setFormError(null);
    setEditingId(entry.id);
    setEditDate(formatBrDateInput(entry.watchedAt));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDate('');
    setFormError(null);
  };

  const saveEdit = async () => {
    if (editingId === null) return;
    const watchedAt = parseBrDateToIso(editDate);
    if (!watchedAt) {
      setFormError('Use o formato DD/MM/AAAA para a data da visualização.');
      return;
    }

    setFormError(null);
    setSavingId(editingId);
    try {
      await updateWatchEntryDate(db, editingId, watchedAt);
      setEditingId(null);
      setEditDate('');
      refresh();
      bumpLibraryVersion();
    } catch (cause) {
      setFormError(toErrorMessage(cause));
    } finally {
      setSavingId(null);
    }
  };

  const remove = async () => {
    if (!pendingRemove) return;
    setRemoving(true);
    setFormError(null);
    try {
      await deleteWatchEntry(db, pendingRemove.id);
      setPendingRemove(null);
      refresh();
      bumpLibraryVersion();
    } catch (cause) {
      setFormError(toErrorMessage(cause));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText variant="subtitle">Histórico de visualizações</AppText>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Registre rewatches e ajuste as datas em que assistiu.
          </AppText>
        </View>
        {history.length >= 1 ? (
          <View style={[styles.countBadge, { backgroundColor: theme.colors.accentSoft }]}>
            <Ionicons name="eye-outline" size={12} color={theme.colors.accent} />
            <AppText variant="label" color={theme.colors.accent}>
              {watchCountLabel(history.length)}
            </AppText>
          </View>
        ) : null}
      </View>

      {loading && data === null ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Carregando histórico…
        </AppText>
      ) : null}

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
        >
          <AppText variant="caption" color={theme.colors.danger}>
            {error}
          </AppText>
          <Button label="Tentar novamente" variant="ghost" size="sm" onPress={refresh} />
        </View>
      ) : null}

      {!loading && !error && history.length === 0 ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Nenhuma visualização registrada ainda.
        </AppText>
      ) : null}

      {history.length > 0 ? (
        <View style={styles.list}>
          {history.map((entry) =>
            editingId === entry.id ? (
              <View
                key={entry.id}
                style={[
                  styles.editBlock,
                  { backgroundColor: theme.colors.surface, borderColor: theme.colors.accent },
                ]}
              >
                <Input
                  label="Nova data"
                  value={editDate}
                  onChangeText={setEditDate}
                  placeholder="DD/MM/AAAA"
                  keyboardType="number-pad"
                  maxLength={10}
                  helper="Formato DD/MM/AAAA."
                />
                <View style={styles.inlineActions}>
                  <Button
                    label="Salvar data"
                    icon="save-outline"
                    size="sm"
                    onPress={saveEdit}
                    loading={savingId === entry.id}
                    disabled={removing}
                  />
                  <Button
                    label="Cancelar"
                    variant="ghost"
                    size="sm"
                    onPress={cancelEdit}
                    disabled={savingId === entry.id}
                  />
                </View>
              </View>
            ) : (
              <View
                key={entry.id}
                style={[
                  styles.entry,
                  { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                ]}
              >
                <View style={styles.entryText}>
                  <AppText variant="bodyStrong">{formatDate(entry.watchedAt)}</AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatRelativeDate(entry.watchedAt)}
                  </AppText>
                </View>
                <Button
                  label="Editar"
                  icon="create-outline"
                  variant="ghost"
                  size="sm"
                  onPress={() => startEdit(entry)}
                  disabled={busy}
                />
                <Button
                  label="Remover"
                  icon="trash-outline"
                  variant="ghost"
                  size="sm"
                  onPress={() => setPendingRemove(entry)}
                  disabled={busy}
                />
              </View>
            )
          )}
        </View>
      ) : null}

      <View
        style={[
          styles.addBlock,
          { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
        ]}
      >
        <Input
          label="Data da visualização"
          value={newDate}
          onChangeText={setNewDate}
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          maxLength={10}
          helper="Preenchida com hoje. Use DD/MM/AAAA para datas retroativas."
          error={formError}
        />
        <Button
          label="Registrar rewatch"
          icon="add-circle-outline"
          size="sm"
          onPress={add}
          loading={adding}
          disabled={busy && !adding}
          fullWidth
        />
      </View>

      <ConfirmDialog
        visible={pendingRemove !== null}
        title="Remover visualização?"
        message={
          pendingRemove
            ? `A visualização de ${formatDate(pendingRemove.watchedAt)} será removida do histórico.`
            : 'A visualização será removida do histórico.'
        }
        confirmLabel="Remover"
        destructive
        loading={removing}
        onCancel={() => {
          if (!removing) setPendingRemove(null);
        }}
        onConfirm={remove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  list: {
    gap: 8,
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 6,
  },
  entryText: {
    flex: 1,
    gap: 1,
  },
  editBlock: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  inlineActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addBlock: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
    gap: 8,
    alignItems: 'flex-start',
  },
});
