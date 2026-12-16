import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AppText } from '@/components/ui/AppText';
import { Poster } from '@/components/ui/Poster';
import { mediaTypeLabel } from '@/utils/format';
import type { TmdbSearchItem } from '@/services/tmdb/types';

const CARD_WIDTH = 104;

export interface ExternalRecommendationSectionProps {
  title: string;
  subtitle?: string;
  items: TmdbSearchItem[];
  onPressItem: (item: TmdbSearchItem) => void;
  actionLabel?: string;
  onActionPress?: () => void;
}

export function ExternalRecommendationSection({
  title,
  subtitle,
  items,
  onPressItem,
  actionLabel,
  onActionPress,
}: ExternalRecommendationSectionProps) {
  const theme = useTheme();
  if (items.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title={title}
        subtitle={subtitle}
        actionLabel={actionLabel}
        onActionPress={onActionPress}
        actionAccessibilityLabel="Ver todas as recomendações"
      />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => `${item.mediaType}-${item.tmdbId}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}${
              item.releaseYear ? `, ${item.releaseYear}` : ''
            }`}
            accessibilityHint="Abre a prévia do título no TMDB"
            onPress={() => onPressItem(item)}
            style={({ pressed }) => [{ width: CARD_WIDTH, opacity: pressed ? 0.82 : 1 }]}
          >
            <Poster
              posterPath={item.posterPath}
              title={item.title}
              width={CARD_WIDTH}
              height={CARD_WIDTH * 1.5}
            />
            <View style={styles.info}>
              <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
                {item.title}
              </AppText>
              <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                {item.releaseYear ? `${item.releaseYear} · ` : ''}
                {mediaTypeLabel(item.mediaType)}
              </AppText>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 28,
  },
  list: {
    gap: 12,
    paddingRight: 20,
  },
  info: {
    marginTop: 8,
    gap: 2,
  },
  title: {
    lineHeight: 20,
    letterSpacing: -0.1,
  },
});
