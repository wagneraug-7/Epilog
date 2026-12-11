import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { formatUserRating } from '@/utils/format';
import { SharePoster } from './SharePoster';
import { SHARE_COLORS } from './theme';
import type { ShareRankingEntry } from './types';

export interface ShareRankingCardProps {
  categoryLabel: string;
  entries: ShareRankingEntry[];
  width: number;
}

interface RowMetrics {
  posterWidth: number;
  posterHeight: number;
  rowGap: number;
  rowPadding: number;
  compact: boolean;
}

/** Espaçamento diminui conforme o Top cresce, para caber até 10 posições. */
function rowMetrics(count: number): RowMetrics {
  if (count <= 3) {
    return {
      posterWidth: 46,
      posterHeight: 68,
      rowGap: 12,
      rowPadding: 10,
      compact: false,
    };
  }
  if (count <= 6) {
    return {
      posterWidth: 40,
      posterHeight: 58,
      rowGap: 8,
      rowPadding: 9,
      compact: false,
    };
  }
  return {
    posterWidth: 32,
    posterHeight: 46,
    rowGap: 6,
    rowPadding: 7,
    compact: true,
  };
}

/**
 * Card de ranking compartilhável, com 3 a 10 posições.
 *
 * A lista é compactada automaticamente: quanto maior o Top, menores o
 * espaçamento e as miniaturas dos pôsteres.
 */
export function ShareRankingCard({
  categoryLabel,
  entries,
  width,
}: ShareRankingCardProps) {
  const metrics = rowMetrics(entries.length);

  return (
    <View style={[styles.card, { width }]}>
      <View style={styles.brandRow}>
        <View style={styles.brand}>
          <View style={styles.brandDot} />
          <AppText variant="overline" color={SHARE_COLORS.accent}>
            Epilog
          </AppText>
        </View>
        <AppText variant="overline" color={SHARE_COLORS.textMuted}>
          Ranking
        </AppText>
      </View>

      <View style={styles.heading}>
        <AppText variant="title" color={SHARE_COLORS.text} numberOfLines={2}>
          Meu Top {entries.length} · {categoryLabel}
        </AppText>
        <AppText variant="caption" color={SHARE_COLORS.textSecondary}>
          Ranking pessoal · notas de 0,1 a 10,0
        </AppText>
      </View>

      <View style={[styles.rows, { gap: metrics.rowGap }]}>
        {entries.map((entry) => {
          const isTopThree = entry.rank <= 3;
          return (
            <View
              key={`${entry.rank}-${entry.title}`}
              style={[styles.row, { paddingVertical: metrics.rowPadding }]}
            >
              <View
                style={[
                  styles.rankBadge,
                  isTopThree && { backgroundColor: SHARE_COLORS.accentSoft },
                ]}
              >
                <AppText
                  variant="label"
                  color={isTopThree ? SHARE_COLORS.accent : SHARE_COLORS.textMuted}
                >
                  #{entry.rank}
                </AppText>
              </View>

              <SharePoster
                posterPath={entry.posterPath}
                title={entry.title}
                width={metrics.posterWidth}
                height={metrics.posterHeight}
                radius={7}
              />

              <View style={styles.rowText}>
                <AppText
                  variant="bodyStrong"
                  color={SHARE_COLORS.text}
                  numberOfLines={metrics.compact ? 1 : 2}
                >
                  {entry.title}
                </AppText>
                {entry.subtitle ? (
                  <AppText
                    variant="caption"
                    color={SHARE_COLORS.textMuted}
                    numberOfLines={1}
                  >
                    {entry.subtitle}
                  </AppText>
                ) : null}
              </View>

              <View style={styles.rowRating}>
                <AppText
                  variant="bodyStrong"
                  color={SHARE_COLORS.star}
                  numberOfLines={1}
                >
                  {formatUserRating(entry.rating)}
                </AppText>
                {metrics.compact ? null : (
                  <AppText variant="caption" color={SHARE_COLORS.textMuted}>
                    /10
                  </AppText>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.footer}>
        <AppText variant="caption" color={SHARE_COLORS.textMuted}>
          Meu diário de filmes e séries
        </AppText>
        <AppText variant="label" color={SHARE_COLORS.accent}>
          Epilog
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: SHARE_COLORS.background,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: SHARE_COLORS.border,
    padding: 20,
    gap: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: SHARE_COLORS.accent,
  },
  heading: {
    gap: 4,
  },
  rows: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: SHARE_COLORS.card,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  rankBadge: {
    minWidth: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  rowRating: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: SHARE_COLORS.border,
    paddingTop: 14,
  },
});
