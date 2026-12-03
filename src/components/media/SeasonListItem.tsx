import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { seasonDisplayName } from '@/features/series/domain/seasonLabel';
import type { SeasonWithProgress } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';

export interface SeasonListItemProps {
  season: SeasonWithProgress;
  /** Séries manuais podem editar temporadas; séries TMDB não. */
  isManual: boolean;
  busy: boolean;
  onOpen: () => void;
  onToggleWatched: (watched: boolean) => void;
  onEdit: () => void;
}

/** Card de temporada com progresso, ação rápida e edição para séries manuais. */
export function SeasonListItem({
  season,
  isManual,
  busy,
  onOpen,
  onToggleWatched,
  onEdit,
}: SeasonListItemProps) {
  const theme = useTheme();
  const isSpecials = season.seasonNumber === 0;
  const allWatched =
    season.episodeCount > 0 && season.watchedEpisodeCount === season.episodeCount;
  const percent =
    season.episodeCount > 0 ? (season.watchedEpisodeCount / season.episodeCount) * 100 : 0;
  const label = seasonDisplayName(season);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: isSpecials ? theme.colors.borderStrong : theme.colors.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${label}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.top, { opacity: pressed ? 0.75 : 1 }]}
      >
        <View style={styles.text}>
          <AppText
            variant="bodyStrong"
            numberOfLines={1}
            color={isSpecials ? theme.colors.accent : undefined}
          >
            {label}
          </AppText>
          <AppText variant="caption" color={theme.colors.textMuted}>
            {season.watchedEpisodeCount} de {season.episodeCount}{' '}
            {season.episodeCount === 1 ? 'episódio' : 'episódios'}
            {isSpecials ? ' · não conta para o progresso da série' : ''}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.colors.textMuted} />
      </Pressable>

      <ProgressBar
        value={percent}
        height={4}
        color={allWatched ? theme.colors.success : theme.colors.accent}
        accessibilityLabel={`Progresso de ${label}`}
      />

      <View style={styles.actions}>
        <Button
          label={allWatched ? 'Desmarcar temporada' : 'Marcar temporada'}
          icon={allWatched ? 'close-circle-outline' : 'checkmark-done'}
          variant="secondary"
          size="sm"
          onPress={() => onToggleWatched(!allWatched)}
          disabled={busy || season.episodeCount === 0}
        />
        {isManual ? (
          <Button
            label="Editar"
            icon="pencil-outline"
            variant="ghost"
            size="sm"
            onPress={onEdit}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
});
