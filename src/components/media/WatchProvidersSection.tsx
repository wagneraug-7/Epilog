import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { useCachedImage } from '@/hooks/useCachedImage';
import { initials, tmdbLogoUrl } from '@/utils/format';
import type { WatchProvider, WatchProviders } from '@/types/models';
import { AppText } from '@/components/ui/AppText';
import { Skeleton } from '@/components/ui/Skeleton';

export interface WatchProvidersSectionProps {
  providers: WatchProviders | null | undefined;
  /** `true` enquanto a consulta sob demanda ao TMDB está em andamento. */
  loading?: boolean;
}

interface Category {
  key: string;
  label: string;
  items: WatchProvider[];
}

function ProviderChip({ provider }: { provider: WatchProvider }) {
  const theme = useTheme();
  const remoteUri = tmdbLogoUrl(provider.logoPath, 'w45');
  const { uri } = useCachedImage(remoteUri);
  const showImage = Boolean(uri);

  return (
    <View
      accessibilityLabel={`${provider.providerName}`}
      style={[
        styles.chip,
        { backgroundColor: theme.colors.surfaceElevated, borderColor: theme.colors.border },
      ]}
    >
      {showImage ? (
        <Image source={{ uri: uri ?? undefined }} style={styles.logo} />
      ) : (
        <View style={[styles.logoFallback, { backgroundColor: theme.colors.surfaceMuted }]}>
          <AppText variant="caption" color={theme.colors.textSecondary} style={styles.initials}>
            {initials(provider.providerName)}
          </AppText>
        </View>
      )}
      <AppText variant="label" numberOfLines={1} style={styles.chipLabel}>
        {provider.providerName}
      </AppText>
    </View>
  );
}

/**
 * Seção "Onde assistir" com os provedores do TMDB para a região `BR`.
 *
 * Exibe streaming, aluguel e compra em linhas separadas. Quando o TMDB não
 * cadastrou nenhum provedor no Brasil, mostra uma mensagem única e discreta.
 */
export function WatchProvidersSection({ providers, loading = false }: WatchProvidersSectionProps) {
  const theme = useTheme();

  if (loading) {
    return (
      <View style={styles.section}>
        <AppText variant="subtitle">Onde assistir</AppText>
        <Skeleton width="80%" height={28} radius={10} />
      </View>
    );
  }

  const categories: Category[] = providers
    ? [
        { key: 'flatrate', label: 'Streaming', items: providers.flatrate },
        { key: 'rent', label: 'Alugar', items: providers.rent },
        { key: 'buy', label: 'Comprar', items: providers.buy },
      ].filter((category) => category.items.length > 0)
    : [];

  return (
    <View style={styles.section}>
      <AppText variant="subtitle">Onde assistir</AppText>

      {categories.length === 0 ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Indisponível em streaming no Brasil.
        </AppText>
      ) : (
        <View style={styles.categories}>
          {categories.map((category) => (
            <View key={category.key} style={styles.category}>
              <AppText variant="label" color={theme.colors.textMuted}>
                {category.label}
              </AppText>
              <View style={styles.chips}>
                {category.items.map((provider) => (
                  <ProviderChip
                    key={`${category.key}-${provider.providerId}`}
                    provider={provider}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}

      {providers?.link ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Dados de disponibilidade fornecidos pelo TMDB.
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  categories: {
    gap: 10,
  },
  category: {
    gap: 6,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
    maxWidth: 210,
  },
  logo: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  logoFallback: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 9,
  },
  chipLabel: {
    flexShrink: 1,
  },
});
