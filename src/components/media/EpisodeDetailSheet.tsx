import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import {
  formatBrDateInput,
  formatDate,
  formatDateTime,
  formatRuntime,
  isEpisodeAired,
  nowIso,
  parseBrDateToIso,
  parseBrDateToIsoDate,
} from '@/utils/date';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { formatUserRating } from '@/utils/format';
import type { Episode } from '@/types/models';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EpisodeStill } from '@/components/ui/EpisodeStill';
import { WatchHistorySection } from '@/components/media/WatchHistorySection';
import { ShareReviewSheet } from '@/components/share/ShareReviewSheet';
import { ImdbRatingBadge } from './ImdbRatingBadge';

export interface EpisodeDetailPatch {
  name?: string | null;
  overview?: string | null;
  airDate?: string | null;
  runtime?: number | null;
  userRating?: number | null;
  notes?: string | null;
}

export interface EpisodeDetailSheetProps {
  episode: Episode;
  mediaItemId: number;
  seasonNumber: number;
  /** Nome da série, usado no card compartilhado do episódio. */
  seriesTitle: string;
  /** Pôster da série, exibido no card compartilhado do episódio. */
  seriesPosterPath: string | null;
  isManual: boolean;
  onClose: () => void;
  onToggleWatched: (watchedAt?: string) => Promise<void>;
  onSave: (patch: EpisodeDetailPatch) => Promise<void>;
  onRequestDelete?: () => void;
}

function parseRating(input: string): { value: number | null; error: string | null } {
  const trimmed = input.trim().replace(',', '.');
  if (!trimmed) return { value: null, error: null };
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0.1 || value > 10) {
    return { value: null, error: 'Use uma nota entre 0,1 e 10,0.' };
  }
  return { value: Math.round(value * 10) / 10, error: null };
}

export function EpisodeDetailSheet({
  episode,
  mediaItemId,
  seasonNumber,
  seriesTitle,
  seriesPosterPath,
  isManual,
  onClose,
  onToggleWatched,
  onSave,
  onRequestDelete,
}: EpisodeDetailSheetProps) {
  const theme = useTheme();
  const [shareOpen, setShareOpen] = useState(false);
  const [rating, setRating] = useState(
    episode.userRating !== null ? formatUserRating(episode.userRating) : ''
  );
  const [notes, setNotes] = useState(episode.notes ?? '');
  const [name, setName] = useState(episode.name ?? '');
  const [airDate, setAirDate] = useState(formatBrDateInput(episode.airDate));
  const [runtime, setRuntime] = useState(
    episode.runtime !== null ? String(episode.runtime) : ''
  );
  const [overview, setOverview] = useState(episode.overview ?? '');
  const [watchDate, setWatchDate] = useState(() => formatBrDateInput(nowIso()));
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aired = isEpisodeAired(episode);
  const dateLabel = episode.airDate
    ? `${aired ? 'Exibida em' : 'Estreia em'} ${formatDate(episode.airDate)}`
    : 'Data de exibição desconhecida';
  const canShare = episode.userRating !== null || Boolean(episode.notes?.trim());
  const episodeCode = `T${String(seasonNumber).padStart(2, '0')}E${String(
    episode.episodeNumber
  ).padStart(2, '0')}`;

  const toggleWatched = async () => {
    let watchedAt: string | undefined;
    if (!episode.watched) {
      const parsed = parseBrDateToIso(watchDate);
      if (!parsed) {
        setError('Use o formato DD/MM/AAAA para a data em que assistiu.');
        return;
      }
      watchedAt = parsed;
    }

    setToggling(true);
    setError(null);
    try {
      await onToggleWatched(watchedAt);
      if (watchedAt) setWatchDate(formatBrDateInput(nowIso()));
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setToggling(false);
    }
  };

  const save = async () => {
    const ratingResult = parseRating(rating);
    if (ratingResult.error) {
      setError(ratingResult.error);
      return;
    }

    let parsedAirDate: string | null | undefined;
    let parsedRuntime: number | null | undefined;

    if (isManual) {
      const airDateInput = airDate.trim();
      if (airDateInput) {
        parsedAirDate = parseBrDateToIsoDate(airDateInput);
        if (!parsedAirDate) {
          setError('Use o formato DD/MM/AAAA para a data de exibição.');
          return;
        }
      } else {
        parsedAirDate = null;
      }

      const runtimeInput = runtime.trim();
      if (runtimeInput) {
        const value = Number(runtimeInput);
        if (!Number.isInteger(value) || value < 0) {
          setError('Informe a duração em minutos (número inteiro maior ou igual a zero).');
          return;
        }
        parsedRuntime = value === 0 ? null : value;
      } else {
        parsedRuntime = null;
      }
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({
        userRating: ratingResult.value,
        notes: notes.trim() ? notes.trim() : null,
        ...(isManual
          ? {
              name: name.trim() ? name.trim() : null,
              airDate: parsedAirDate,
              runtime: parsedRuntime,
              overview: overview.trim() ? overview.trim() : null,
            }
          : {}),
      });
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalSheet
        visible
        title={`T${seasonNumber} · E${episode.episodeNumber}`}
        onClose={onClose}
        footer={
          <View style={styles.footer}>
            <Button
              label="Salvar alterações"
              icon="save-outline"
              onPress={save}
              loading={saving}
              disabled={toggling}
              fullWidth
            />
            {canShare ? (
              <Button
                label="Compartilhar imagem"
                icon="share-social-outline"
                variant="secondary"
                size="sm"
                onPress={() => setShareOpen(true)}
                disabled={saving || toggling}
                fullWidth
              />
            ) : null}
            {isManual && onRequestDelete ? (
              <Button
                label="Excluir episódio"
                icon="trash-outline"
                variant="danger"
                size="sm"
                onPress={onRequestDelete}
                fullWidth
              />
            ) : null}
          </View>
        }
      >
      <EpisodeStill stillPath={episode.stillPath} size="w780" radius={14} />

      <View style={styles.identity}>
        <AppText variant="overline" color={theme.colors.accent}>
          T{seasonNumber} · E{episode.episodeNumber}
        </AppText>
        <AppText variant="title" numberOfLines={3}>
          {episode.name ?? 'Sem título'}
        </AppText>
        <View style={styles.metaRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            {dateLabel}
          </AppText>
          {episode.runtime ? (
            <>
              <View style={[styles.dot, { backgroundColor: theme.colors.textMuted }]} />
              <AppText variant="caption" color={theme.colors.textMuted}>
                {formatRuntime(episode.runtime)}
              </AppText>
            </>
          ) : null}
          <ImdbRatingBadge rating={episode.imdbRating} />
        </View>
        {episode.watched && episode.watchedAt ? (
          <AppText variant="caption" color={theme.colors.success}>
            Assistido em {formatDateTime(episode.watchedAt)}
          </AppText>
        ) : null}
      </View>

      {!episode.watched ? (
        <Input
          label="Data em que assistiu"
          value={watchDate}
          onChangeText={setWatchDate}
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          maxLength={10}
          helper="Preenchida com hoje. Use DD/MM/AAAA para registrar uma data retroativa."
        />
      ) : null}

      <Button
        label={episode.watched ? 'Desmarcar como assistido' : 'Marcar como assistido'}
        icon={episode.watched ? 'close-circle-outline' : 'checkmark-circle-outline'}
        variant="secondary"
        onPress={toggleWatched}
        loading={toggling}
        disabled={saving}
        fullWidth
      />

      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

      <WatchHistorySection mediaItemId={mediaItemId} episodeId={episode.id} />

      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

      <View style={styles.block}>
        <AppText variant="subtitle">Sinopse</AppText>
        <AppText
          variant="body"
          color={episode.overview ? theme.colors.textSecondary : theme.colors.textMuted}
        >
          {episode.overview ?? 'Sem sinopse cadastrada.'}
        </AppText>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

      <View style={styles.block}>
        <View style={styles.ratingHeader}>
          <Ionicons name="star" size={14} color={theme.colors.star} />
          <AppText variant="subtitle">Avaliação e anotações</AppText>
        </View>
        <Input
          label="Sua nota (0,1 a 10,0)"
          value={rating}
          onChangeText={setRating}
          placeholder="Ex.: 8,5"
          keyboardType="decimal-pad"
          helper="Deixe vazio para remover a nota. O valor é arredondado para 1 casa decimal."
        />
        <Input
          label="Anotações"
          value={notes}
          onChangeText={setNotes}
          placeholder="O que você achou deste episódio?"
          multiline
          maxLength={4000}
          helper="As anotações ficam somente neste aparelho."
        />
      </View>

      {isManual ? (
        <>
          <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
          <View style={styles.block}>
            <AppText variant="subtitle">Dados do episódio</AppText>
            <Input label="Título" value={name} onChangeText={setName} placeholder="Opcional" />
            <Input
              label="Data de exibição"
              value={airDate}
              onChangeText={setAirDate}
              placeholder="DD/MM/AAAA"
              keyboardType="number-pad"
              maxLength={10}
            />
            <Input
              label="Duração (minutos)"
              value={runtime}
              onChangeText={setRuntime}
              placeholder="Ex.: 45"
              keyboardType="number-pad"
            />
            <Input
              label="Sinopse"
              value={overview}
              onChangeText={setOverview}
              placeholder="Opcional"
              multiline
            />
          </View>
        </>
      ) : null}

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
        >
          <AppText variant="caption" color={theme.colors.danger}>
            {error}
          </AppText>
        </View>
      ) : null}
      </ModalSheet>

      {shareOpen ? (
        <ShareReviewSheet
          data={{
            kind: 'episode',
            title: episode.name?.trim() || `Episódio ${episode.episodeNumber}`,
            subtitle: seriesTitle,
            episodeCode,
            posterPath: seriesPosterPath,
            rating: episode.userRating,
            notes: episode.notes,
          }}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: 8,
  },
  identity: {
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
  block: {
    gap: 8,
  },
  ratingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
});
