import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { formatWatchDuration } from '@/utils/format';
import type { LibraryStats, LibraryStatus } from '@/types/models';

export interface StatsOverviewCardProps {
  stats: LibraryStats;
}

const STATUS_ROWS: { status: LibraryStatus; label: string }[] = [
  { status: 'WATCHING', label: 'Em andamento' },
  { status: 'COMPLETED', label: 'Concluídos' },
  { status: 'PLANNED', label: 'Planejados' },
  { status: 'PAUSED', label: 'Pausados' },
  { status: 'DROPPED', label: 'Abandonados' },
];

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

interface MetricProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  detail: string | null;
  accessibilityLabel: string;
}

function Metric({ icon, label, value, detail, accessibilityLabel }: MetricProps) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.metric,
        { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
      ]}
    >
      <View style={styles.metricHeader}>
        <Ionicons name={icon} size={14} color={theme.colors.accent} />
        <AppText variant="caption" color={theme.colors.textMuted}>
          {label}
        </AppText>
      </View>
      <AppText variant="title">{value}</AppText>
      {detail ? (
        <AppText variant="caption" color={theme.colors.accent}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * Resumo de estatísticas da biblioteca. O cabeçalho concentra o tempo total
 * assistido e pode ser recolhido para liberar espaço na lista.
 */
export function StatsOverviewCard({ stats }: StatsOverviewCardProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(true);

  const duration = formatWatchDuration(stats.totalWatchMinutes);
  const movieDetail =
    stats.totalMovieWatches > stats.completedMovies
      ? `${pluralize(stats.totalMovieWatches, 'visualização', 'visualizações')} no total`
      : null;
  const episodeDetail =
    stats.totalEpisodeWatches > stats.watchedEpisodes
      ? `${pluralize(stats.totalEpisodeWatches, 'visualização', 'visualizações')} no total`
      : null;

  const toggle = () => setExpanded((current) => !current);

  const accessibilitySummary =
    `Estatísticas da biblioteca. Tempo total assistido: ${duration}. ` +
    `Filmes assistidos: ${pluralize(
      stats.completedMovies,
      'filme',
      'filmes'
    )}${movieDetail ? `, ${movieDetail}` : ''}. ` +
    `Episódios assistidos: ${pluralize(
      stats.watchedEpisodes,
      'episódio',
      'episódios'
    )}${episodeDetail ? `, ${episodeDetail}` : ''}. ` +
    (expanded ? 'Toque para recolher os detalhes.' : 'Toque para ver o resumo por status.');

  return (
    <View
      style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilitySummary}
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={({ pressed }) => [styles.header, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={styles.headerText}>
          <AppText variant="overline" color={theme.colors.accent}>
            Estatísticas
          </AppText>
          <AppText variant="display">{duration}</AppText>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Tempo total assistido
          </AppText>
        </View>
        <View
          style={[
            styles.chevron,
            { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
          ]}
        >
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.colors.textSecondary}
          />
        </View>
      </Pressable>

      {expanded ? (
        <>
          <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

          <View style={styles.metrics}>
            <Metric
              icon="film-outline"
              label="Filmes assistidos"
              value={stats.completedMovies}
              detail={movieDetail}
              accessibilityLabel={`Filmes assistidos: ${pluralize(
                stats.completedMovies,
                'filme',
                'filmes'
              )}${movieDetail ? `, ${movieDetail}` : ''}.`}
            />
            <Metric
              icon="tv-outline"
              label="Episódios assistidos"
              value={stats.watchedEpisodes}
              detail={episodeDetail}
              accessibilityLabel={`Episódios assistidos: ${pluralize(
                stats.watchedEpisodes,
                'episódio',
                'episódios'
              )}${episodeDetail ? `, ${episodeDetail}` : ''}.`}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

          <View style={styles.statusBlock}>
            <AppText variant="label" color={theme.colors.textSecondary}>
              Resumo por status
            </AppText>
            <View style={styles.statusRow}>
              {STATUS_ROWS.map(({ status, label }) => {
                const count = stats.byStatus[status] ?? 0;
                return (
                  <View
                    key={status}
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={`${label}: ${pluralize(count, 'título', 'títulos')}.`}
                    style={[
                      styles.statusChip,
                      {
                        backgroundColor: theme.statusSoftColor(status),
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[styles.statusDot, { backgroundColor: theme.statusColor(status) }]}
                    />
                    <AppText variant="caption" color={theme.colors.textSecondary}>
                      {label}
                    </AppText>
                    <AppText variant="bodyStrong" color={theme.statusColor(status)}>
                      {count}
                    </AppText>
                  </View>
                );
              })}
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  chevron: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  metrics: {
    flexDirection: 'row',
    gap: 10,
  },
  metric: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusBlock: {
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
