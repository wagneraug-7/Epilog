import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaWithProgress } from '@/database/repositories/mediaRepository';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { describeTmdbError, TmdbError } from '@/services/tmdb/client';
import type { TmdbErrorKind } from '@/services/tmdb/client';
import type { TmdbSearchFilter, TmdbSearchItem } from '@/services/tmdb/types';
import { useTheme } from '@/theme/ThemeProvider';
import { requestSearchReset, subscribeSearchReset } from '@/state/searchSession';
import { Screen } from '@/components/layout/Screen';
import { TabScreenHeader } from '@/components/layout/TabScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState } from '@/components/ui/EmptyState';
import { RowSkeleton } from '@/components/ui/Skeleton';
import { Poster } from '@/components/ui/Poster';
import { Button } from '@/components/ui/Button';
import { statusLabel } from '@/features/library/domain/status';
import { mediaTypeLabel, truncate } from '@/utils/format';
import type { MediaItemWithProgress } from '@/types/models';

const FILTERS: { label: string; value: TmdbSearchFilter }[] = [
  { label: 'Tudo', value: 'all' },
  { label: 'Filmes', value: 'movie' },
  { label: 'Séries', value: 'series' },
];

const DEBOUNCE_MS = 375;

interface SearchError {
  message: string;
  /** Tipo original do `TmdbError` (para distinguir falha de rede). */
  kind: TmdbErrorKind | null;
}

type SearchRow =
  | { key: string; kind: 'local'; item: MediaItemWithProgress }
  | { key: string; kind: 'tmdb'; item: TmdbSearchItem };

function LocalResultRow({
  item,
  onPress,
}: {
  item: MediaItemWithProgress;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, na sua biblioteca, ${mediaTypeLabel(item.mediaType)}`}
      accessibilityHint="Abre os detalhes do título salvo"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Poster posterPath={item.posterPath} title={item.title} width={54} height={80} radius={8} />
      <View style={styles.rowContent}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {item.title}
        </AppText>
        <View style={styles.rowMeta}>
          <Badge label="Na biblioteca" />
          <AppText variant="caption" color={theme.colors.textMuted}>
            {mediaTypeLabel(item.mediaType)}
            {item.releaseYear ? ` · ${item.releaseYear}` : ''}
          </AppText>
        </View>
        <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
          {statusLabel(item.status)}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

function TmdbResultRow({
  item,
  onPress,
}: {
  item: TmdbSearchItem;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${mediaTypeLabel(item.mediaType)}${
        item.releaseYear ? `, ${item.releaseYear}` : ''
      }`}
      accessibilityHint="Abre a prévia do título"
      onPress={onPress}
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
  );
}

export default function SearchScreen() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const theme = useTheme();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TmdbSearchFilter>('all');
  const [localItems, setLocalItems] = useState<MediaItemWithProgress[]>([]);
  const [tmdbResults, setTmdbResults] = useState<TmdbSearchItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SearchError | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState<boolean | null>(null);

  const requestSeq = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const term = query.trim();
  const normalizedTerm = term.toLocaleLowerCase('pt-BR');
  const hasQuery = term.length >= 2;

  // Revalida a chave e recarrega a biblioteca local ao ganhar foco.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      client
        .hasApiKey()
        .then((value) => {
          if (!active) return;
          setHasKey(value);
          if (!value) {
            setTmdbResults(null);
            setLoading(false);
            setError(null);
          }
        })
        .catch(() => {
          if (active) setHasKey(true);
        });

      listMediaWithProgress(db)
        .then((items) => {
          if (active) setLocalItems(items);
        })
        .catch(() => {
          if (active) setLocalItems([]);
        });

      return () => {
        active = false;
      };
    }, [client, db])
  );

  const localResults = useMemo(() => {
    if (!hasQuery) return [];
    return localItems
      .filter((item) => filter === 'all' || item.mediaType === filter)
      .filter(
        (item) =>
          item.title.toLocaleLowerCase('pt-BR').includes(normalizedTerm) ||
          (item.originalTitle ?? '').toLocaleLowerCase('pt-BR').includes(normalizedTerm)
      )
      .slice(0, 8);
  }, [filter, hasQuery, localItems, normalizedTerm]);

  const performSearch = useCallback(
    (value: string, activeFilter: TmdbSearchFilter) => {
      const seq = requestSeq.current + 1;
      requestSeq.current = seq;
      setLoading(true);
      setError(null);

      client
        .search(value, activeFilter)
        .then((items) => {
          if (requestSeq.current !== seq) return;
          setTmdbResults(items);
        })
        .catch((cause: unknown) => {
          if (requestSeq.current !== seq) return;
          setError({
            message: describeTmdbError(cause),
            kind: cause instanceof TmdbError ? cause.kind : null,
          });
          setTmdbResults([]);
        })
        .finally(() => {
          if (requestSeq.current !== seq) return;
          setLoading(false);
        });
    },
    [client]
  );

  // Busca reativa com debounce; cancela timers e requisições antigas.
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    requestSeq.current += 1;

    if (!hasKey || !hasQuery) {
      return;
    }

    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      performSearch(term, filter);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [filter, hasKey, hasQuery, performSearch, term]);

  const submit = useCallback(() => {
    Keyboard.dismiss();
    if (!hasQuery) {
      setInputError('Digite pelo menos 2 caracteres para pesquisar.');
      return;
    }

    setInputError(null);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (!hasKey) return;
    performSearch(term, filter);
  }, [filter, hasKey, hasQuery, performSearch, term]);

  const changeFilter = useCallback(
    (value: TmdbSearchFilter) => {
      if (value === filter) return;
      setFilter(value);
      if (hasQuery && hasKey) {
        setLoading(true);
        setTmdbResults(null);
        setError(null);
      }
    },
    [filter, hasKey, hasQuery]
  );

  const handleQueryChange = useCallback(
    (value: string) => {
      const nextTerm = value.trim();

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      requestSeq.current += 1;

      if (nextTerm.length < 2) {
        setTmdbResults(null);
        setLoading(false);
        setError(null);
      } else if (hasKey) {
        setTmdbResults(null);
        setError(null);
        setLoading(true);
      }

      setQuery(value);
      setInputError(
        nextTerm.length === 1 ? 'Digite pelo menos 2 caracteres para pesquisar.' : null
      );
    },
    [hasKey]
  );

  const clearSearch = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    requestSeq.current += 1;
    setQuery('');
    setInputError(null);
    setTmdbResults(null);
    setError(null);
    setLoading(false);
    Keyboard.dismiss();
  }, []);

  const retry = useCallback(() => {
    if (!hasQuery || !hasKey) return;
    performSearch(term, filter);
  }, [filter, hasKey, hasQuery, performSearch, term]);

  // Limpa a busca somente quando o usuário troca para outra aba da barra
  // inferior; abrir detalhes e voltar mantém termo e resultados.
  useEffect(() => subscribeSearchReset(clearSearch), [clearSearch]);

  const localKeys = useMemo(
    () =>
      new Set(
        localResults
          .filter((item) => item.tmdbId !== null)
          .map((item) => `${item.mediaType}:${item.tmdbId}`)
      ),
    [localResults]
  );

  const tmdbFiltered = useMemo(
    () =>
      (tmdbResults ?? []).filter(
        (item) => !localKeys.has(`${item.mediaType}:${item.tmdbId}`)
      ),
    [localKeys, tmdbResults]
  );

  const rows = useMemo<SearchRow[]>(
    () => [
      ...localResults.map((item) => ({
        key: `local-${item.mediaType}-${item.id}`,
        kind: 'local' as const,
        item,
      })),
      ...tmdbFiltered.map((item) => ({
        key: `tmdb-${item.mediaType}-${item.tmdbId}`,
        kind: 'tmdb' as const,
        item,
      })),
    ],
    [localResults, tmdbFiltered]
  );

  const showNoKey = hasKey === false;
  const isInitialState = !term && !showNoKey;
  const isOfflineError = error?.kind === 'network';
  const isEmptyResult =
    hasKey !== null && hasQuery && !loading && !error && rows.length === 0;
  const hasLocalResults = localResults.length > 0;

  return (
    <Screen scroll={false} padded={false} topPadding={0}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <TabScreenHeader
              eyebrow="Descubra"
              title="Pesquisar"
              subtitle="Busque na sua biblioteca e no TMDB"
            />

            <View style={styles.form}>
              <View
                style={[
                  styles.searchBox,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: inputError ? theme.colors.danger : theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="search"
                  size={18}
                  color={theme.colors.textMuted}
                  style={styles.searchIcon}
                />
                <TextInput
                  value={query}
                  onChangeText={handleQueryChange}
                  onSubmitEditing={submit}
                  placeholder="Ex.: Cidade de Deus, Breaking Bad…"
                  placeholderTextColor={theme.colors.textMuted}
                  selectionColor={theme.colors.accent}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Pesquisar títulos na biblioteca e no TMDB"
                  style={[styles.searchInput, { color: theme.colors.text }]}
                />
                {query.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Limpar busca"
                    onPress={clearSearch}
                    hitSlop={8}
                    style={styles.clearIcon}
                  >
                    <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              {inputError ? (
                <AppText variant="caption" color={theme.colors.danger} style={styles.inputError}>
                  {inputError}
                </AppText>
              ) : null}

              <Button
                label="Pesquisar"
                icon="search"
                onPress={submit}
                disabled={loading}
                fullWidth
              />

              <SegmentedControl
                options={FILTERS}
                value={filter}
                onChange={changeFilter}
                accessibilityLabel="Filtrar resultados por tipo"
              />
            </View>

            {showNoKey ? (
              <View
                style={[
                  styles.notice,
                  {
                    backgroundColor: theme.colors.accentSoft,
                    borderColor: theme.colors.accent,
                  },
                ]}
              >
                <View style={styles.noticeHeading}>
                  <Ionicons name="key-outline" size={18} color={theme.colors.accent} />
                  <AppText variant="bodyStrong" color={theme.colors.accent}>
                    TMDB não conectado
                  </AppText>
                </View>
                <AppText variant="caption" color={theme.colors.textSecondary}>
                  A busca mostra apenas os títulos da sua biblioteca. Adicione sua chave do
                  TMDB para buscar online.
                </AppText>
                <Button
                  label="Abrir configurações"
                  icon="settings-outline"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    requestSearchReset();
                    router.push('/settings');
                  }}
                />
              </View>
            ) : null}

            {loading && hasQuery ? (
              <View
                style={styles.skeletons}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Buscando títulos no TMDB"
              >
                {hasLocalResults ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    Buscando no TMDB…
                  </AppText>
                ) : (
                  <>
                    <RowSkeleton />
                    <RowSkeleton />
                    <RowSkeleton />
                  </>
                )}
              </View>
            ) : null}

            {error && !hasLocalResults ? (
              isOfflineError ? (
                <View style={styles.errorWrapper}>
                  <EmptyState
                    icon="cloud-offline-outline"
                    title="Busca online sem conexão"
                    message="A busca no TMDB precisa de internet. Seus títulos salvos continuam disponíveis offline — e você pode cadastrar este título manualmente agora."
                    actionLabel="Cadastrar manualmente"
                    actionIcon="create-outline"
                    onActionPress={() => router.push('/add')}
                    secondaryActionLabel="Tentar novamente"
                    secondaryActionIcon="refresh"
                    onSecondaryActionPress={retry}
                  />
                </View>
              ) : (
                <View style={styles.errorWrapper}>
                  <ErrorState message={error.message} onRetry={retry} compact />
                </View>
              )
            ) : null}

            {error && hasLocalResults ? (
              <View
                style={[
                  styles.inlineError,
                  {
                    backgroundColor: theme.colors.warningSoft,
                    borderColor: theme.colors.warning,
                  },
                ]}
              >
                <AppText variant="caption" color={theme.colors.warning} style={styles.flexText}>
                  {error.message} Mostrando apenas os títulos da sua biblioteca.
                </AppText>
                <Button label="Tentar" variant="ghost" size="sm" onPress={retry} />
              </View>
            ) : null}

            {hasQuery && !loading && rows.length > 0 ? (
              <AppText variant="caption" color={theme.colors.textMuted}>
                {localResults.length > 0
                  ? `${localResults.length} na sua biblioteca`
                  : ''}
                {localResults.length > 0 && tmdbFiltered.length > 0 ? ' · ' : ''}
                {tmdbFiltered.length > 0 ? `${tmdbFiltered.length} no TMDB` : ''}
              </AppText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          isInitialState ? (
            <EmptyState
              icon="search-outline"
              title="Encontre seu próximo título"
              message="Pesquise na sua biblioteca ou no TMDB para adicionar filmes e séries com capa, sinopse, temporadas e episódios."
            />
          ) : isEmptyResult ? (
            <EmptyState
              icon="telescope-outline"
              title={showNoKey ? 'Nenhum título na sua biblioteca' : 'Nenhum resultado'}
              message={
                showNoKey
                  ? `Não encontramos “${term}” na sua biblioteca. Conecte o TMDB para buscar online ou cadastre manualmente.`
                  : `Não encontramos nada para “${term}”. Tente outro termo ou ajuste o filtro.`
              }
              actionLabel={showNoKey ? 'Cadastrar manualmente' : 'Limpar busca'}
              actionIcon={showNoKey ? 'create-outline' : 'close-circle-outline'}
              onActionPress={showNoKey ? () => router.push('/add') : clearSearch}
            />
          ) : undefined
        }
        ListFooterComponent={
          isOfflineError ? undefined : (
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
        renderItem={({ item }) =>
          item.kind === 'local' ? (
            <LocalResultRow
              item={item.item}
              onPress={() =>
                router.push(
                  item.item.mediaType === 'movie'
                    ? { pathname: '/movie/[id]', params: { id: String(item.item.id) } }
                    : { pathname: '/series/[id]', params: { id: String(item.item.id) } }
                )
              }
            />
          ) : (
            <TmdbResultRow
              item={item.item}
              onPress={() =>
                router.push({
                  pathname: '/preview',
                  params: {
                    mediaType: item.item.mediaType,
                    tmdbId: String(item.item.tmdbId),
                  },
                })
              }
            />
          )
        }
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
  searchBox: {
    height: 50,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: 'center',
  },
  searchIcon: {
    position: 'absolute',
    left: 14,
    zIndex: 1,
  },
  clearIcon: {
    position: 'absolute',
    right: 14,
    zIndex: 1,
  },
  searchInput: {
    height: 50,
    paddingHorizontal: 44,
    paddingVertical: 0,
    fontSize: 15,
    textAlign: 'left',
    textAlignVertical: 'center',
  },
  inputError: {
    marginTop: -6,
    marginLeft: 2,
  },
  notice: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  noticeHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skeletons: {
    gap: 10,
  },
  errorWrapper: {
    marginTop: 2,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  flexText: {
    flex: 1,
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
