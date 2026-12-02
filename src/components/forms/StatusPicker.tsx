import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { ModalSheet } from '@/components/ui/ModalSheet';
import {
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  STATUS_ORDER,
} from '@/features/library/domain/status';
import type { LibraryStatus } from '@/types/models';

export interface StatusPickerProps {
  visible: boolean;
  current: LibraryStatus;
  onSelect: (status: LibraryStatus) => void;
  onClose: () => void;
  title?: string;
}

export function StatusPicker({
  visible,
  current,
  onSelect,
  onClose,
  title = 'Status na biblioteca',
}: StatusPickerProps) {
  const theme = useTheme();
  return (
    <ModalSheet visible={visible} title={title} onClose={onClose}>
      <View style={styles.list}>
        {STATUS_ORDER.map((status) => {
          const selected = status === current;
          return (
            <Pressable
              key={status}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${STATUS_LABELS[status]}. ${STATUS_DESCRIPTIONS[status]}`}
              onPress={() => onSelect(status)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surface,
                  borderColor: selected ? theme.colors.accent : theme.colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View
                style={[styles.dot, { backgroundColor: theme.statusColor(status) }]}
              />
              <View style={styles.optionText}>
                <AppText variant="bodyStrong">{STATUS_LABELS[status]}</AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {STATUS_DESCRIPTIONS[status]}
                </AppText>
              </View>
              {selected ? (
                <Ionicons name="checkmark-circle" size={20} color={theme.colors.accent} />
              ) : null}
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
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
});
