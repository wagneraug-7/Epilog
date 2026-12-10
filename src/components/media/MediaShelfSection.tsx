import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { SectionHeader } from '@/components/ui/SectionHeader';
import { MediaCard } from '@/components/media/MediaCard';
import type { MediaItemWithProgress } from '@/types/models';

const CARD_WIDTH = 104;

export interface MediaShelfSectionProps {
  title: string;
  subtitle?: string;
  items: MediaItemWithProgress[];
  onPressItem: (item: MediaItemWithProgress) => void;
}

/** Prateleira horizontal reutilizável no estilo Netflix. */
export function MediaShelfSection({
  title,
  subtitle,
  items,
  onPressItem,
}: MediaShelfSectionProps) {
  if (items.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title={title} subtitle={subtitle} />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => `${item.mediaType}-${item.id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            width={CARD_WIDTH}
            showRating
            onPress={() => onPressItem(item)}
          />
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
});
