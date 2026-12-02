import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  DuplicateMediaError,
  createMediaItem,
  findMediaByTmdbId,
} from '@/database/repositories/mediaRepository';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import {
  createInputFromTmdbMovie,
  createInputFromTmdbSeries,
} from '@/features/media/domain/tmdbImport';
import { STATUS_LABELS } from '@/features/library/domain/status';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { Poster } from '@/components/ui/Poster';
import { AppText } from '@/components/ui/AppText';
import { Badge, StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/EmptyState';
import { StatusPicker } from '@/components/forms/StatusPicker';
import { mediaTypeLabel } from '@/utils/format';
import { formatRuntime } from '@/utils/date';
import type { LibraryStatus, MediaType } from '@/types/models';

export default function PreviewScreen() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const theme = useTheme();
  const params = useLocalSearchParams<{ mediaType?: string; tmdbId?: string }>();

  const mediaType: MediaType = params.mediaType === 'series' ? 'series' : 'movie';
  const tmdbId = Number(params.tmdbId ?? '');
  const validId = Number.isInteger(tmdbId) && tmdbId > 0;

  const [status, setStatus] = useState<LibraryStatus>('PLANNED');
  const [statusOpen, setStatusOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data, loading, error, refresh } = useAsyncData(
    async () => {
      if (!validId) throw new Error('Identificador do TMDB inválido.');
      const existing = await findMediaByTmdbId(db, mediaType, tmdbId);
      if (mediaType === 'movie') {
        const details = await client.getMovieDetails(tmdbId);
        return { existing, movie: details, bundle: null };
      }
      const bundle = await client.getSeriesBundle(tmdbId);
      return { existing, movie: null, bundle };
    },
    [db, client, mediaType, tmdbId, validId]
  );

  const episodeCount = useMemo(() => {
    if (!data?.bundle) return 0;
    return data.bundle.seasons.reduce((total, season) => total + season.episodes.length, 0);
  }, [data]);

  const add = async () => {
    if (!data) return;
    setSaving(true);
    setSaveError(null);
    try {
      const input = data.movie
        ? createInputFromTmdbMovie(data.movie, status)
        : createInputFromTmdbSeries(data.bundle!, status);
      const id = await createMediaItem(db, input);
      bumpLibraryVersion();
      router.replace(
        mediaType === 'movie'
          ? { pathname: '/movie/[id]', params: { id: String(id) } }
          : { pathname: '/series/[id]', params: { id: String(id) } }
      );
    } catch (cause) {
      if (cause instanceof DuplicateMediaError) {
        setSaveError(cause.message);
        refresh();
      } else {
        setSaveError(toErrorMessage(cause));
      }
    } finally {
      setSaving(false);
    }
  };

  const openExisting = () => {
    if (!data?.existing) return;
    router.replace(
      mediaType === 'movie'
        ? { pathname: '/movie/[id]', params: { id: String(data.existing.id) } }
        : { pathname: '/series/[id]', params: { id: String(data.existing.id) } }
    );
  };

  const details = data?.movie;

  return (
    <DetailScreen onBack={() => router.back()} title="Adicionar título">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {loading && !data ? (
          <View style={styles.loading}>
            <Skeleton width={130} height={195} radius={14} style={styles.posterSkeleton} />
            <Skeleton width="70%" height={20} />
            <Skeleton width="45%" height={14} />
            <Skeleton width="100%" height={80} radius={12} />
            <AppText variant="caption" color={theme.colors.textMuted} align="center">
              Buscando detalhes no TMDB…
            </AppText>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorWrapper}>
            <ErrorState
              message={error}
              onRetry={refresh}
            />
            <Button
              label="Cadastrar manualmente"
              icon="create-outline"
              variant="secondary"
              onPress={() =>
                router.replace({ pathname: '/add', params: { type: mediaType } })
              }
              fullWidth
            />
          </View>
        ) : null}

        {data ? (
          <>
            {data.existing ? (
              <View
                style={[styles.existing, { backgroundColor: theme.colors.accentSoft }]}
              >
                <AppText variant="bodyStrong" color={theme.colors.accent}>
                  Já está na sua biblioteca
                </AppText>
                <AppText variant="caption" color={theme.colors.textSecondary}>
                  Status atual: {STATUS_LABELS[data.existing.status]}
                </AppText>
                <Button
                  label="Abrir na biblioteca"
                  icon="arrow-forward"
                  size="sm"
                  onPress={openExisting}
                />
              </View>
            ) : null}

            <View style={styles.hero}>
              <Poster
                posterPath={details?.posterPath ?? data.bundle?.media.posterPath ?? null}
                title={details?.title ?? data.bundle?.media.title ?? 'Título'}
                width={130}
                height={195}
                radius={14}
                size="w342"
              />
              <View style={styles.heroText}>
                <AppText variant="title" numberOfLines={3}>
                  {details?.title ?? data.bundle?.media.title ?? 'Título'}
                </AppText>
                <View style={styles.metaRow}>
                  <Badge label={mediaTypeLabel(mediaType)} />
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {details?.releaseYear ?? data.bundle?.media.releaseYear ?? 'Ano desconhecido'}
                  </AppText>
                </View>
                {(details?.runtime ?? data.bundle?.media.runtime) ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatRuntime(details?.runtime ?? data.bundle?.media.runtime)}
                  </AppText>
                ) : null}
                {(details?.genres ?? data.bundle?.media.genres ?? []).length > 0 ? (
                  <AppText variant="caption" color={theme.colors.textSecondary}>
                    {(details?.genres ?? data.bundle?.media.genres ?? []).join(' · ')}
                  </AppText>
                ) : null}
              </View>
            </View>

            {details?.overview ?? data.bundle?.media.overview ? (
              <View style={styles.block}>
                <AppText variant="subtitle">Sinopse</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>
                  {details?.overview ?? data.bundle?.media.overview}
                </AppText>
              </View>
            ) : null}

            {data.bundle ? (
              <View
                style={[
                  styles.infoCard,
                  { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
                ]}
              >
                <AppText variant="bodyStrong">
                  {data.bundle.seasons.length}{' '}
                  {data.bundle.seasons.length === 1 ? 'temporada' : 'temporadas'} ·{' '}
                  {episodeCount} {episodeCount === 1 ? 'episódio' : 'episódios'}
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Temporadas especiais não são importadas. Você poderá ajustar tudo depois.
                </AppText>
                {data.bundle.warnings.length > 0 ? (
                  <View style={styles.warnings}>
                    {data.bundle.warnings.map((warning) => (
                      <AppText key={warning} variant="caption" color={theme.colors.warning}>
                        {warning}
                      </AppText>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}

            {data.existing ? null : (
              <>
                <View style={styles.block}>
                  <AppText variant="label" color={theme.colors.textSecondary}>
                    Status inicial
                  </AppText>
                  <Button
                    label={`Status: ${STATUS_LABELS[status]}`}
                    icon="pricetag-outline"
                    variant="secondary"
                    onPress={() => setStatusOpen(true)}
                    fullWidth
                  />
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    “Em dia” é calculado automaticamente; o Epilog nunca conclui uma série sozinho.
                  </AppText>
                </View>

                {saveError ? (
                  <View
                    accessibilityRole="alert"
                    style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
                  >
                    <AppText variant="caption" color={theme.colors.danger}>
                      {saveError}
                    </AppText>
                  </View>
                ) : null}

                <Button
                  label="Adicionar à biblioteca"
                  icon="add"
                  size="lg"
                  onPress={add}
                  loading={saving}
                  fullWidth
                />
              </>
            )}

            <View style={styles.statusFooter}>
              <StatusBadge status={data.existing?.status ?? status} />
            </View>
          </>
        ) : null}
      </ScrollView>

      <StatusPicker
        visible={statusOpen}
        current={status}
        onClose={() => setStatusOpen(false)}
        onSelect={(value) => {
          setStatus(value);
          setStatusOpen(false);
        }}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 20,
  },
  loading: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 20,
  },
  posterSkeleton: {
    marginBottom: 4,
  },
  errorWrapper: {
    gap: 12,
  },
  existing: {
    borderRadius: 14,
    padding: 14,
    gap: 8,
    alignItems: 'flex-start',
  },
  hero: {
    flexDirection: 'row',
    gap: 16,
  },
  heroText: {
    flex: 1,
    gap: 6,
    paddingTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  block: {
    gap: 8,
  },
  infoCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  warnings: {
    gap: 4,
    marginTop: 4,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
  statusFooter: {
    alignItems: 'flex-start',
  },
});
