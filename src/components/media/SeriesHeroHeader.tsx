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

export interface SeriesHeroHeaderProps {
  item: Pick<
    MediaItem,
    'posterPath' | 'title' | 'originalTitle' | 'releaseYear' | 'productionStatus' | 'status'
  >;
  busy: boolean;
  onChangeStatus: () => void;
}

/** Bloco de identidade da série: pôster, títulos, ano, produção e status pessoal. */
export function SeriesHeroHeader({ item, busy, onChangeStatus }: SeriesHeroHeaderProps) {
  const theme = useTheme();
  const productionLabel = productionStatusLabel(item.productionStatus);

  return (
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
  );
}

export interface SeriesHeaderActionsProps {
  canRefreshTmdb: boolean;
  refreshing: boolean;
  onRefreshTmdb: () => void;
  onDelete: () => void;
}

/** Ações de cabeçalho do `DetailScreen`: atualizar TMDB e remover da biblioteca. */
export function SeriesHeaderActions({
  canRefreshTmdb,
  refreshing,
  onRefreshTmdb,
  onDelete,
}: SeriesHeaderActionsProps) {
  return (
    <View style={styles.headerActions}>
      {canRefreshTmdb ? (
        <IconButton
          icon="refresh"
          accessibilityLabel="Atualizar metadados do TMDB"
          onPress={onRefreshTmdb}
          disabled={refreshing}
        />
      ) : null}
      <IconButton
        icon="trash-outline"
        accessibilityLabel="Remover série da biblioteca"
        onPress={onDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
