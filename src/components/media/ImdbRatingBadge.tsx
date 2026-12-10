import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { formatUserRating } from '@/utils/format';

const BADGE_SURFACE = '#1C2029';
const BADGE_BORDER = '#232834';
const BADGE_TEXT = '#F4F6FA';

export interface ImdbRatingBadgeProps {
  rating: number | null | undefined;
}

/**
 * Selo discreto com a nota IMDb do título.
 *
 * Fica oculto quando não há nota; usa superfície/borda neutras escuras (sem
 * amarelo) e texto claro de alto contraste em ambos os temas.
 */
export function ImdbRatingBadge({ rating }: ImdbRatingBadgeProps) {
  if (rating === null || rating === undefined || !Number.isFinite(rating)) {
    return null;
  }

  const label = formatUserRating(rating);

  return (
    <View
      accessibilityLabel={`Nota IMDb ${label} de 10`}
      style={[
        styles.badge,
        { backgroundColor: BADGE_SURFACE, borderColor: BADGE_BORDER },
      ]}
    >
      <AppText variant="label" color={BADGE_TEXT} style={styles.text}>
        IMDb {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  text: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
});
