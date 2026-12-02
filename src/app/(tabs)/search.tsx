import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { describeTmdbError } from '@/services/tmdb/client';
import type { TmdbSearchFilter, TmdbSearchItem } from '@/services/tmdb/types';
import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { RowSkeleton } from '@/components/ui/Skeleton';
import { Poster } from '@/components/ui/Poster';
import { Button } from '@/components/ui/Button';
import { mediaTypeLabel, truncate } from '@/utils/format';

const FILTERS: { label: string; value: TmdbSearchFilter }[] = [
  { label: 'Tudo', value: 'all' },
  { label: 'Filmes', value: 'movie' },
  { label: 'Séries', value: 'series' },
];

export default function SearchScreen() {
  const client = useTmdbClient();
  const theme = useTheme();

  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [filter, setFilter] = useState<TmdbSearchFilter>('all');
  const [results, setResults] = useState<TmdbSearchItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let active = true;
    client
      .hasApiKey()
      .then((value) => {
        if (active) setHasKey(value);
      })
      .catch(() => {
        if (active) setHasKey(true);
      });
    return () => {
      active = false;
    };
  }, [client]);

  useEffect(() => {
    if (!submitted) return;
    let active = true;

    client
      .search(submitted, filter)
      .then((items) => {
        if (!active) return;
        setResults(items);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(describeTmdbError(cause));
        setResults([]);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client, submitted, filter, nonce]);

  const startRequest = useCallback(() => {
    setLoading(true);
    setError(null);
  }, []);

  const submit = useCallback(() => {
    const term = query.trim();
    if (term.length < 2) {
      setInputError('Digite pelo menos 2 caracteres para pesquisar.');
      return;
    }
    setInputError(null);
    setResults(null);
    startRequest();
    setSubmitted(term);
    setNonce((value) => value + 1);
  }, [query, startRequest]);

  const changeFilter = useCallback(
    (value: TmdbSearchFilter) => {
      setFilter(value);
      if (submitted) startRequest();
    },
    [submitted, startRequest]
  );

  const retry = useCallback(() => {
    startRequest();
    setNonce((value) => value + 1);
  }, [startRequest]);

  const showNoKey = hasKey === false;
  const isInitialState = !submitted && !loading;
  const isEmptyResult = submitted && !loading && !error && results !== null && results.length === 0;

  return (
    <Screen scroll={false} padded={false}>
      <FlatList
        data={results ?? []}
        keyExtractor={(item) => `${item.mediaType}-${item.tmdbId}`}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeader
              eyebrow="Descubra"
              title="Pesquisar"
              subtitle="Busque filmes e séries no TMDB"
            />

            {showNoKey ? (
              <EmptyState
                icon="key-outline"
                title="Conecte o TMDB"
                message="Adicione sua chave do TMDB nas configurações para pesquisar e importar títulos. Você também pode cadastrar tudo manualmente."
                actionLabel="Abrir configurações"
                onActionPress={() => router.push('/settings')}
              />
            ) : (
              <View style={styles.form}>
                <Input
                  placeholder="Ex.: Cidade de Deus, Breaking Bad…"
                  value={query}
                  onChangeText={(value) => {
                    setQuery(value);
                    if (inputError) setInputError(null);
                  }}
                  onSubmitEditing={submit}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={inputError}
                  accessibilityLabel="Pesquisar títulos no TMDB"
                />
                <Button label="Pesquisar" icon="search" onPress={submit} disabled={loading} fullWidth />
                <SegmentedControl
                  options={FILTERS}
                  value={filter}
                  onChange={changeFilter}
                  accessibilityLabel="Filtrar resultados por tipo"
                />
              </View>
            )}

            {loading ? (
              <View style={styles.skeletons}>
                <RowSkeleton />
                <RowSkeleton />
                <RowSkeleton />
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorWrapper}>
                <ErrorState message={error} onRetry={retry} compact />
              </View>
            ) : null}

            {results && results.length > 0 && !loading ? (
              <AppText variant="caption" color={theme.colors.textMuted}>
                {results.length === 1
                  ? '1 resultado encontrado'
                  : `${results.length} resultados encontrados`}
              </AppText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          isInitialState && !showNoKey ? (
            <EmptyState
              icon="search-outline"
              title="Encontre seu próximo título"
              message="Pesquise no TMDB para adicionar filmes e séries com capa, sinopse, temporadas e episódios."
            />
          ) : isEmptyResult ? (
            <EmptyState
              icon="telescope-outline"
              title="Nenhum resultado"
              message={`Não encontramos nada para “${submitted}”. Tente outro termo ou ajuste o filtro.`}
            />
          ) : undefined
        }
        ListFooterComponent={
          showNoKey ? undefined : (
            <View style={styles.footer}>
              <Button
                label="Cadastrar manualmente"
                icon="create-outline"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/add')}
              />
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}${
              item.releaseYear ? `, ${item.releaseYear}` : ''
            }`}
            onPress={() =>
              router.push({
                pathname: '/preview',
                params: { mediaType: item.mediaType, tmdbId: String(item.tmdbId) },
              })
            }
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Poster
              posterPath={item.posterPath}
              title={item.title}
              width={54}
              height={80}
              radius={8}
              size="w185"
            />
            <View style={styles.rowContent}>
              <AppText variant="bodyStrong" numberOfLines={2}>
                {item.title}
              </AppText>
              <View style={styles.rowMeta}>
                <Badge label={mediaTypeLabel(item.mediaType)} />
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {item.releaseYear ? String(item.releaseYear) : 'Ano desconhecido'}
                </AppText>
              </View>
              {item.overview ? (
                <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
                  {truncate(item.overview, 160)}
                </AppText>
              ) : null}
            </View>
            <Ionicons name="add-circle-outline" size={22} color={theme.colors.accent} />
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  header: {
    gap: 16,
    marginBottom: 16,
  },
  form: {
    gap: 12,
  },
  skeletons: {
    gap: 10,
  },
  errorWrapper: {
    marginTop: 2,
  },
  separator: {
    height: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  rowContent: {
    flex: 1,
    gap: 4,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footer: {
    marginTop: 24,
    alignItems: 'center',
  },
});
