import React from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { formatShortDate } from '@/utils/date';
import type { SeriesProgress } from '@/features/series/domain/progress';
import type { Episode } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';

export interface SeriesProgressCardProps {
  progress: SeriesProgress;
  /** Temporadas regulares (>= 1) — a temporada 0 não entra na contagem oficial. */
  regularSeasonCount: number;
  /** Total de temporadas conhecidas, incluindo especiais. */
  seasonCount: number;
  /** Episódios regulares já exibidos e ainda não assistidos. */
  airedUnwatched: number;
  /** Registro do próximo episódio, para a ação rápida. */
  nextEpisodeRecord: Episode | null;
  busy: boolean;
  refreshingMetadata: boolean;
  canRefreshTmdb: boolean;
  completionSuggested: boolean;
  onMarkNext: () => void;
  onRefreshTmdb: () => void;
  onComplete: () => void;
}

/**
 * Progresso oficial da série (temporadas regulares) + próximo episódio +
 * sugestão de conclusão. Especiais não entram nas contagens nem no atalho.
 */
export function SeriesProgressCard({
  progress,
  regularSeasonCount,
  seasonCount,
  airedUnwatched,
  nextEpisodeRecord,
  busy,
  refreshingMetadata,
  canRefreshTmdb,
  completionSuggested,
  onMarkNext,
  onRefreshTmdb,
  onComplete,
}: SeriesProgressCardProps) {
  const theme = useTheme();
  const nextEpisode = progress.nextEpisode;

  return (
    <>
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
        <ProgressBar value={progress.percent} accessibilityLabel="Progresso da série" />
        <AppText variant="caption" color={theme.colors.textMuted}>
          {progress.watchedEpisodes} de {progress.totalEpisodes}{' '}
          {progress.totalEpisodes === 1 ? 'episódio' : 'episódios'} · {regularSeasonCount}{' '}
          {regularSeasonCount === 1 ? 'temporada' : 'temporadas'}
        </AppText>

        {progress.totalEpisodes === 0 ? (
          <AppText variant="caption" color={theme.colors.textMuted}>
            {seasonCount > 0
              ? 'Nenhum episódio regular cadastrado. Os especiais aparecem na lista de temporadas.'
              : 'Nenhum episódio cadastrado ainda.'}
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
              onPress={onMarkNext}
              loading={busy}
            />
          ) : null}
          {canRefreshTmdb ? (
            <Button
              label="Atualizar do TMDB"
              icon="refresh-outline"
              variant="secondary"
              size="sm"
              onPress={onRefreshTmdb}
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
            onPress={onComplete}
            loading={busy}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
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
});
