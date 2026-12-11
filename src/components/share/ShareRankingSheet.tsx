import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { shareCapturedView } from './capture';
import { ShareRankingCard } from './ShareRankingCard';
import type { ShareRankingEntry } from './types';

const MIN_POSITIONS = 3;
const MAX_POSITIONS = 10;

export interface ShareRankingSheetProps {
  categoryLabel: string;
  entries: ShareRankingEntry[];
  onClose: () => void;
}

function clampCount(value: number, max: number): number {
  if (max <= MIN_POSITIONS) return max;
  return Math.min(Math.max(MIN_POSITIONS, value), Math.min(MAX_POSITIONS, max));
}

/**
 * Prévia e exportação do ranking da categoria ativa.
 *
 * O usuário escolhe entre 3 e 10 posições (limitado ao total avaliado) e o
 * card é recapturado com o espaçamento correspondente.
 */
export function ShareRankingSheet({
  categoryLabel,
  entries,
  onClose,
}: ShareRankingSheetProps) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.max(220, Math.min(340, windowWidth - 80));

  const maxCount = Math.min(MAX_POSITIONS, entries.length);
  const [count, setCount] = useState(() => clampCount(5, maxCount));
  const [cardSize, setCardSize] = useState({ width: cardWidth, height: 0 });
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View> | null>(null);

  const options = useMemo(() => {
    const values: number[] = [];
    for (let value = MIN_POSITIONS; value <= maxCount; value += 1) {
      values.push(value);
    }
    return values;
  }, [maxCount]);

  const selected = entries.slice(0, count);

  const share = async () => {
    setSharing(true);
    setError(null);
    try {
      await shareCapturedView(cardRef, {
        dialogTitle: `Compartilhar ${categoryLabel} — Top ${count}`,
        width: cardSize.width,
        height: cardSize.height,
      });
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setSharing(false);
    }
  };

  return (
    <ModalSheet
      visible
      title="Compartilhar ranking"
      onClose={onClose}
      footer={
        <Button
          label="Compartilhar imagem"
          icon="share-social-outline"
          onPress={share}
          loading={sharing}
          fullWidth
        />
      }
    >
      <View style={styles.selectorHeader}>
        <AppText variant="bodyStrong">Posições no card</AppText>
        <AppText variant="caption" color={theme.colors.textMuted}>
          De 3 a 10, limitado aos {entries.length} itens avaliados nesta categoria.
        </AppText>
      </View>

      <View style={styles.selector} accessibilityRole="radiogroup">
        {options.map((value) => {
          const isSelected = value === count;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`Top ${value}`}
              onPress={() => setCount(value)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: isSelected
                    ? theme.colors.accent
                    : theme.colors.surfaceMuted,
                  borderColor: isSelected ? theme.colors.accent : theme.colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <AppText
                variant="label"
                color={isSelected ? theme.colors.accentText : theme.colors.textSecondary}
              >
                {value}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View
        ref={cardRef}
        collapsable={false}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setCardSize({ width, height });
        }}
        style={[styles.preview, { width: cardWidth }]}
      >
        <ShareRankingCard
          categoryLabel={categoryLabel}
          entries={selected}
          width={cardWidth}
        />
      </View>

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
        >
          <AppText variant="caption" color={theme.colors.danger}>
            {error}
          </AppText>
        </View>
      ) : null}

      <AppText variant="caption" color={theme.colors.textMuted}>
        A imagem é gerada no aparelho e não é enviada para nenhum servidor.
      </AppText>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  selectorHeader: {
    gap: 2,
  },
  selector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minWidth: 38,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  preview: {
    alignSelf: 'center',
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
});
