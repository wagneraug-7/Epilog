import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { formatUserRating } from '@/utils/format';
import type { MediaType } from '@/types/models';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export interface MediaReviewValue {
  userRating: number | null;
  notes: string | null;
}

export interface MediaRatingSheetProps {
  visible: boolean;
  mediaType: MediaType;
  title: string;
  initialRating: number | null;
  initialNotes: string | null;
  episodeAverageRating?: number | null;
  ratedEpisodeCount?: number;
  onClose: () => void;
  onSave: (review: MediaReviewValue) => Promise<void> | void;
}

/** Atalhos de nota usados acima do teclado numérico. */
const PRESET_RATINGS = [5, 6, 7, 8, 9, 10];

export function parseRatingInput(input: string): {
  value: number | null;
  error: string | null;
} {
  const trimmed = input.trim().replace(',', '.');
  if (!trimmed) return { value: null, error: null };

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0.1 || parsed > 10) {
    return { value: null, error: 'A nota deve estar entre 0,1 e 10,0.' };
  }
  return { value: Math.round(parsed * 10) / 10, error: null };
}

function pluralizeEpisodes(count: number): string {
  return `${count} ${count === 1 ? 'episódio avaliado' : 'episódios avaliados'}`;
}

/**
 * Edição da avaliação pessoal (0,1–10,0) e das anotações gerais de um
 * filme ou série. Reutiliza o `ModalSheet` e as mesmas regras do
 * `updateMediaReview`.
 */
export function MediaRatingSheet({
  visible,
  mediaType,
  title,
  initialRating,
  initialNotes,
  episodeAverageRating = null,
  ratedEpisodeCount = 0,
  onClose,
  onSave,
}: MediaRatingSheetProps) {
  const theme = useTheme();
  const [rating, setRating] = useState(
    initialRating !== null ? formatUserRating(initialRating) : ''
  );
  const [notes, setNotes] = useState(initialNotes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsed = parseRatingInput(rating);
  const mediaLabel = mediaType === 'series' ? 'série' : 'filme';
  const showEpisodeAverage =
    mediaType === 'series' && episodeAverageRating !== null && ratedEpisodeCount > 0;

  const save = async () => {
    const result = parseRatingInput(rating);
    if (result.error) {
      setError(result.error);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({
        userRating: result.value,
        notes: notes.trim() ? notes.trim() : null,
      });
      onClose();
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <Button
          label="Salvar avaliação"
          icon="save-outline"
          onPress={save}
          loading={saving}
          disabled={saving}
          fullWidth
        />
      }
    >
      <View style={styles.block}>
        <View style={styles.blockHeader}>
          <Ionicons name="star" size={15} color={theme.colors.star} />
          <AppText variant="subtitle">Sua nota</AppText>
        </View>
        <AppText variant="caption" color={theme.colors.textMuted}>
          De 0,1 a 10,0, com uma casa decimal. Deixe vazio para remover a nota deste{' '}
          {mediaLabel}.
        </AppText>
        <Input
          label="Nota"
          value={rating}
          onChangeText={(value) => {
            setRating(value);
            setError(null);
          }}
          placeholder="Ex.: 8,5"
          keyboardType="decimal-pad"
          maxLength={4}
          helper="Use vírgula ou ponto. O valor é arredondado para 1 casa decimal."
        />

        <View style={styles.presets}>
          {PRESET_RATINGS.map((value) => {
            const selected = parsed.value !== null && Math.abs(parsed.value - value) < 0.001;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Definir nota ${value}`}
                onPress={() => {
                  setRating(formatUserRating(value));
                  setError(null);
                }}
                style={({ pressed }) => [
                  styles.preset,
                  {
                    backgroundColor: selected
                      ? theme.colors.starSoft
                      : theme.colors.surfaceMuted,
                    borderColor: selected ? theme.colors.star : 'transparent',
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <AppText
                  variant="label"
                  color={selected ? theme.colors.star : theme.colors.textSecondary}
                >
                  {formatUserRating(value)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {rating.trim() ? (
          <Button
            label="Limpar nota"
            icon="close-circle-outline"
            variant="ghost"
            size="sm"
            onPress={() => {
              setRating('');
              setError(null);
            }}
          />
        ) : null}

        {showEpisodeAverage ? (
          <View style={[styles.averageBox, { backgroundColor: theme.colors.surfaceMuted }]}>
            <Ionicons name="analytics-outline" size={15} color={theme.colors.textSecondary} />
            <AppText variant="caption" color={theme.colors.textSecondary} style={styles.flex}>
              Média dos episódios: {formatUserRating(episodeAverageRating)} ·{' '}
              {pluralizeEpisodes(ratedEpisodeCount)}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

      <Input
        label="Anotações gerais"
        value={notes}
        onChangeText={setNotes}
        placeholder={`O que você achou deste ${mediaLabel}?`}
        multiline
        maxLength={4000}
        helper="Anotações e resenhas ficam somente neste dispositivo."
      />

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
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  preset: {
    minWidth: 46,
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  averageBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    padding: 10,
  },
  flex: {
    flex: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
});
