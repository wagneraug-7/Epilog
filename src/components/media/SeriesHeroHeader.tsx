import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { productionStatusLabel } from '@/features/library/domain/status';
import type { MediaItem } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Poster } from '@/components/ui/Poster';
import { MediaReviewCard } from './MediaReviewCard';
import { ImdbRatingBadge } from './ImdbRatingBadge';

export interface SeriesHeroHeaderProps {
  item: Pick<
    MediaItem,
    | 'posterPath'
    | 'title'
    | 'originalTitle'
    | 'releaseYear'
    | 'productionStatus'
    | 'status'
    | 'userRating'
    | 'notes'
    | 'imdbRating'
  >;
  episodeAverageRating: number | null;
  ratedEpisodeCount: number;
  busy: boolean;
  onChangeStatus: () => void;
  onOpenRating: () => void;
  /** Exibido apenas quando há nota ou resenha para compartilhar. */
  onShare?: () => void;
}

/** Bloco de identidade da série: pôster, títulos, status e avaliação pessoal. */
export function SeriesHeroHeader({
  item,
  episodeAverageRating,
  ratedEpisodeCount,
  busy,
  onChangeStatus,
  onOpenRating,
  onShare,
}: SeriesHeroHeaderProps) {
  const theme = useTheme();
  const productionLabel = productionStatusLabel(item.productionStatus);

  return (
    <View style={styles.container}>
      <View style={styles.hero}>
        <Poster
          posterPath={item.posterPath}
          title={item.title}
          width={130}
          height={195}
          radius={14}
        />
        <View style={styles.heroText}>
          <AppText variant="title" numberOfLines={4}>
            {item.title}
          </AppText>
          {item.originalTitle && item.originalTitle !== item.title ? (
            <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
              {item.originalTitle}
            </AppText>
          ) : null}
          <View style={styles.metaRow}>
            <Badge label="Série" />
            <AppText variant="caption" color={theme.colors.textMuted}>
              {item.releaseYear ?? 'Ano desconhecido'}
            </AppText>
            <ImdbRatingBadge rating={item.imdbRating} />
          </View>
          {productionLabel ? (
            <AppText variant="caption" color={theme.colors.textMuted}>
              {productionLabel}
            </AppText>
          ) : null}
          <View style={styles.statusRow}>
            <StatusBadge status={item.status} />
            <Button
              label="Alterar"
              variant="ghost"
              size="sm"
              onPress={onChangeStatus}
              disabled={busy}
            />
          </View>
        </View>
      </View>

      <MediaReviewCard
        mediaType="series"
        userRating={item.userRating}
        notes={item.notes}
        episodeAverageRating={episodeAverageRating}
        ratedEpisodeCount={ratedEpisodeCount}
        onPress={onOpenRating}
      />

      {onShare ? (
        <Button
          label="Compartilhar avaliação"
          icon="share-social-outline"
          variant="secondary"
          onPress={onShare}
          fullWidth
        />
      ) : null}
    </View>
  );
}

export interface MediaHeaderActionsProps {
  /** Exibe o botão de atualizar quando o título veio do TMDB. */
  canRefreshTmdb: boolean;
  refreshing: boolean;
  onRefreshTmdb: () => void;
  onDelete: () => void;
  refreshLabel?: string;
  deleteLabel?: string;
}

/**
 * Ações de cabeçalho do `DetailScreen`: atualizar metadados (TMDB + IMDb) e
 * remover da biblioteca. Compartilhado entre filmes e séries.
 */
export function MediaHeaderActions({
  canRefreshTmdb,
  refreshing,
  onRefreshTmdb,
  onDelete,
  refreshLabel = 'Atualizar metadados do TMDB',
  deleteLabel = 'Remover da biblioteca',
}: MediaHeaderActionsProps) {
  return (
    <View style={styles.headerActions}>
      {canRefreshTmdb ? (
        <IconButton
          icon="refresh"
          accessibilityLabel={refreshLabel}
          onPress={onRefreshTmdb}
          disabled={refreshing}
        />
      ) : null}
      <IconButton
        icon="trash-outline"
        accessibilityLabel={deleteLabel}
        onPress={onDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  hero: {
    flexDirection: 'row',
    gap: 16,
  },
  heroText: {
    flex: 1,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
