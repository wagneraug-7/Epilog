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
  { status: 'REWATCHING', label: 'Reassistindo' },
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
      style={[styles.metric, { backgroundColor: theme.colors.surfaceMuted }]}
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
    (stats.rewatchCycles > 0
      ? `${pluralize(
          stats.rewatchCycles,
          'ciclo de reassistida',
          'ciclos de reassistida'
        )}. `
      : '') +
    (expanded ? 'Toque para recolher os detalhes.' : 'Toque para ver o resumo por status.');

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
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
          style={[styles.chevron, { backgroundColor: theme.colors.surfaceMuted }]}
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

          {stats.rewatchCycles > 0 ? (
            <View
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${pluralize(
                stats.rewatchCycles,
                'ciclo de reassistida concluído',
                'ciclos de reassistida concluídos'
              )}.`}
              style={[
                styles.rewatchRow,
                { backgroundColor: theme.statusSoftColor('REWATCHING') },
              ]}
            >
              <Ionicons
                name="repeat"
                size={14}
                color={theme.statusColor('REWATCHING')}
              />
              <AppText variant="caption" color={theme.statusColor('REWATCHING')}>
                {pluralize(
                  stats.rewatchCycles,
                  'ciclo de reassistida',
                  'ciclos de reassistida'
                )}
              </AppText>
            </View>
          ) : null}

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
    borderRadius: 18,
    padding: 18,
    gap: 14,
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
    borderRadius: 14,
    padding: 14,
    gap: 3,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rewatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusBlock: {
    gap: 10,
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
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
