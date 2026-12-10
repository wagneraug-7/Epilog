import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { LIBRARY_SORT_OPTIONS } from '@/features/library/domain/sorting';
import type { LibrarySortOption } from '@/features/library/domain/sorting';

export interface LibrarySortSheetProps {
  visible: boolean;
  selected: LibrarySortOption;
  onSelect: (option: LibrarySortOption) => void;
  onClose: () => void;
}

export function LibrarySortSheet({
  visible,
  selected,
  onSelect,
  onClose,
}: LibrarySortSheetProps) {
  const theme = useTheme();

  return (
    <ModalSheet visible={visible} title="Ordenar biblioteca" onClose={onClose}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Critério de ordenação da biblioteca"
        style={styles.list}
      >
        {LIBRARY_SORT_OPTIONS.map((option) => {
          const active = option.value === selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${option.label}. ${option.description}`}
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: active ? theme.colors.accentSoft : theme.colors.surface,
                  borderColor: active ? theme.colors.accent : theme.colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View style={styles.text}>
                <AppText
                  variant="bodyStrong"
                  color={active ? theme.colors.accent : theme.colors.text}
                >
                  {option.label}
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {option.description}
                </AppText>
              </View>
              {active ? (
                <Ionicons
                  name="checkmark-circle"
                  size={22}
                  color={theme.colors.accent}
                  accessible={false}
                />
              ) : (
                <View style={[styles.dot, { borderColor: theme.colors.borderStrong }]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
});
