import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { formatUserRating } from '@/utils/format';
import { SharePoster } from './SharePoster';
import { SHARE_COLORS } from './theme';
import { shareReviewKindLabel, type ShareReviewData } from './types';

export interface ShareCardProps {
  data: ShareReviewData;
  width: number;
  includeNotes: boolean;
}

export function ShareCard({ data, width, includeNotes }: ShareCardProps) {
  const notes = data.notes?.trim() ?? '';
  const showNotes = includeNotes && notes.length > 0;
  const hasRating = data.rating !== null && data.rating !== undefined;
  const rewatchLabel = data.rewatchActive
    ? 'Reassistindo'
    : data.rewatchCount && data.rewatchCount >= 1
      ? `Rewatch · ${data.rewatchCount + 1}ª vez`
      : null;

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
          {shareReviewKindLabel(data.kind)}
        </AppText>
      </View>

      <View style={styles.hero}>
        <SharePoster
          posterPath={data.posterPath}
          title={data.title}
          width={92}
          height={138}
          radius={12}
        />

        <View style={styles.info}>
          {data.episodeCode ? (
            <View style={styles.codeChip}>
              <AppText variant="overline" color={SHARE_COLORS.accent}>
                {data.episodeCode}
              </AppText>
            </View>
          ) : null}

          <AppText variant="title" color={SHARE_COLORS.text} numberOfLines={3}>
            {data.title}
          </AppText>

          {data.subtitle ? (
            <AppText
              variant="caption"
              color={SHARE_COLORS.textSecondary}
              numberOfLines={2}
            >
              {data.subtitle}
            </AppText>
          ) : null}

          {rewatchLabel ? (
            <View style={styles.rewatchChip}>
              <AppText variant="overline" color={SHARE_COLORS.rewatch}>
                {rewatchLabel}
              </AppText>
            </View>
          ) : null}

          {hasRating ? (
            <View style={styles.ratingRow}>
              <AppText variant="display" color={SHARE_COLORS.star}>
                {formatUserRating(data.rating)}
              </AppText>
              <View style={styles.ratingScale}>
                <AppText variant="caption" color={SHARE_COLORS.textMuted}>
                  de
                </AppText>
                <AppText variant="bodyStrong" color={SHARE_COLORS.textSecondary}>
                  10
                </AppText>
              </View>
            </View>
          ) : (
            <AppText variant="overline" color={SHARE_COLORS.textMuted}>
              Resenha
            </AppText>
          )}
        </View>
      </View>

      {showNotes ? (
        <View style={styles.notesBox}>
          <View style={[styles.notesAccent, { backgroundColor: SHARE_COLORS.accent }]} />
          <AppText variant="body" color={SHARE_COLORS.textSecondary} style={styles.notesText}>
            {notes}
          </AppText>
        </View>
      ) : null}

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
    gap: 18,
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
  hero: {
    flexDirection: 'row',
    gap: 16,
  },
  info: {
    flex: 1,
    gap: 6,
  },
  codeChip: {
    alignSelf: 'flex-start',
    backgroundColor: SHARE_COLORS.accentSoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  rewatchChip: {
    alignSelf: 'flex-start',
    backgroundColor: SHARE_COLORS.rewatchSoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    marginTop: 4,
  },
  ratingScale: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    paddingBottom: 5,
  },
  notesBox: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: SHARE_COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SHARE_COLORS.border,
    padding: 14,
  },
  notesAccent: {
    width: 3,
    borderRadius: 2,
  },
  notesText: {
    flex: 1,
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
