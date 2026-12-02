import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  DuplicateMediaError,
  createMediaItem,
} from '@/database/repositories/mediaRepository';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { DetailScreen } from '@/components/layout/DetailScreen';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/AppText';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusPicker } from '@/components/forms/StatusPicker';
import { STATUS_LABELS } from '@/features/library/domain/status';
import type { GeneratedSeason, LibraryStatus, MediaType } from '@/types/models';

interface FormErrors {
  title?: string;
  releaseYear?: string;
  runtime?: string;
  seasonNumber?: string;
  episodeCount?: string;
}

function parseOptionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export default function AddManualScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const params = useLocalSearchParams<{ type?: string }>();

  const [mediaType, setMediaType] = useState<MediaType>(
    params.type === 'series' ? 'series' : 'movie'
  );
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [overview, setOverview] = useState('');
  const [posterPath, setPosterPath] = useState('');
  const [genres, setGenres] = useState('');
  const [runtime, setRuntime] = useState('');
  const [status, setStatus] = useState<LibraryStatus>('PLANNED');
  const [seasonNumber, setSeasonNumber] = useState('1');
  const [episodeCount, setEpisodeCount] = useState('0');

  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateId, setDuplicateId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);

  const validate = (): boolean => {
    const next: FormErrors = {};
    if (!title.trim()) next.title = 'Informe o título.';

    const year = parseOptionalInt(releaseYear);
    if (year !== null) {
      if (!Number.isInteger(year) || year < 1800 || year > 2100) {
        next.releaseYear = 'Use um ano entre 1800 e 2100.';
      }
    }

    const runtimeValue = parseOptionalInt(runtime);
    if (mediaType === 'movie' && runtimeValue !== null) {
      if (!Number.isInteger(runtimeValue) || runtimeValue <= 0 || runtimeValue > 1200) {
        next.runtime = 'Informe a duração em minutos (1 a 1200).';
      }
    }

    if (mediaType === 'series') {
      const season = parseOptionalInt(seasonNumber);
      if (season === null || !Number.isInteger(season) || season < 0 || season > 100) {
        next.seasonNumber = 'Use um número de temporada entre 0 e 100.';
      }
      const count = parseOptionalInt(episodeCount);
      if (count === null || !Number.isInteger(count) || count < 0 || count > 300) {
        next.episodeCount = 'Informe de 0 a 300 episódios.';
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    setFormError(null);
    setDuplicateId(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const year = parseOptionalInt(releaseYear);
      const runtimeValue = parseOptionalInt(runtime);
      const genreList = Array.from(
        new Set(
          genres
            .split(',')
            .map((genre) => genre.trim())
            .filter(Boolean)
        )
      );

      let seasons: GeneratedSeason[] | undefined;
      if (mediaType === 'series') {
        const season = parseOptionalInt(seasonNumber) ?? 1;
        const count = parseOptionalInt(episodeCount) ?? 0;
        if (count > 0) {
          seasons = [
            {
              seasonNumber: season,
              name: `Temporada ${season}`,
              episodes: Array.from({ length: count }, (_, index) => ({
                episodeNumber: index + 1,
                name: `Episódio ${index + 1}`,
              })),
            },
          ];
        }
      }

      const id = await createMediaItem(db, {
        mediaType,
        title: title.trim(),
        originalTitle: originalTitle.trim() || null,
        releaseYear: year,
        overview: overview.trim() || null,
        posterPath: posterPath.trim() || null,
        genres: genreList,
        runtime: mediaType === 'movie' ? runtimeValue : null,
        status,
        isManual: true,
        seasons,
      });

      bumpLibraryVersion();
      router.replace(
        mediaType === 'movie'
          ? { pathname: '/movie/[id]', params: { id: String(id) } }
          : { pathname: '/series/[id]', params: { id: String(id) } }
      );
    } catch (error) {
      if (error instanceof DuplicateMediaError) {
        setDuplicateId(error.existingId);
        setFormError(error.message);
      } else {
        setFormError(error instanceof Error ? error.message : 'Não foi possível salvar o título.');
      }
    } finally {
      setSaving(false);
    }
  };

  const openExisting = () => {
    if (!duplicateId) return;
    router.replace(
      mediaType === 'movie'
        ? { pathname: '/movie/[id]', params: { id: String(duplicateId) } }
        : { pathname: '/series/[id]', params: { id: String(duplicateId) } }
    );
  };

  return (
    <DetailScreen onBack={() => router.back()} title="Cadastro manual">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <AppText variant="title">Cadastrar título</AppText>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Preencha o essencial. Você poderá editar temporadas e episódios depois.
          </AppText>
        </View>

        <SegmentedControl
          options={[
            { label: 'Filme', value: 'movie' },
            { label: 'Série', value: 'series' },
          ]}
          value={mediaType}
          onChange={(value) => setMediaType(value)}
          accessibilityLabel="Tipo de mídia"
        />

        <Input
          label="Título"
          required
          value={title}
          onChangeText={setTitle}
          placeholder="Nome do filme ou série"
          error={errors.title}
        />
        <Input
          label="Título original"
          value={originalTitle}
          onChangeText={setOriginalTitle}
          placeholder="Opcional"
          autoCapitalize="none"
        />
        <Input
          label="Ano de lançamento"
          value={releaseYear}
          onChangeText={setReleaseYear}
          placeholder="Ex.: 2008"
          keyboardType="number-pad"
          maxLength={4}
          error={errors.releaseYear}
        />
        <Input
          label="Sinopse"
          value={overview}
          onChangeText={setOverview}
          placeholder="Opcional"
          multiline
          numberOfLines={4}
        />
        <Input
          label="Capa"
          value={posterPath}
          onChangeText={setPosterPath}
          placeholder="URL da imagem ou caminho do TMDB (/abc.jpg)"
          autoCapitalize="none"
          autoCorrect={false}
          helper="Se ficar vazio, o Epilog mostra um marcador com as iniciais."
        />
        <Input
          label="Gêneros"
          value={genres}
          onChangeText={setGenres}
          placeholder="Drama, Crime, Ficção científica"
          helper="Separe os gêneros por vírgula."
        />

        {mediaType === 'movie' ? (
          <Input
            label="Duração (minutos)"
            value={runtime}
            onChangeText={setRuntime}
            placeholder="Ex.: 136"
            keyboardType="number-pad"
            maxLength={4}
            error={errors.runtime}
          />
        ) : (
          <View style={styles.seasonRow}>
            <Input
              label="Temporada"
              value={seasonNumber}
              onChangeText={setSeasonNumber}
              keyboardType="number-pad"
              maxLength={3}
              error={errors.seasonNumber}
              containerStyle={styles.half}
            />
            <Input
              label="Episódios"
              value={episodeCount}
              onChangeText={setEpisodeCount}
              keyboardType="number-pad"
              maxLength={3}
              error={errors.episodeCount}
              helper="0 = adicionar depois"
              containerStyle={styles.half}
            />
          </View>
        )}

        <View style={styles.statusBlock}>
          <AppText variant="label" color={theme.colors.textSecondary}>
            Status
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Alterar status. Atual: ${STATUS_LABELS[status]}`}
            onPress={() => setStatusPickerOpen(true)}
            style={({ pressed }) => [
              styles.statusRow,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <StatusBadge status={status} />
            <AppText variant="caption" color={theme.colors.textMuted}>
              Alterar
            </AppText>
          </Pressable>
        </View>

        {formError ? (
          <View
            accessibilityRole="alert"
            style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
          >
            <AppText variant="caption" color={theme.colors.danger}>
              {formError}
            </AppText>
            {duplicateId ? (
              <Button
                label="Abrir título existente"
                size="sm"
                variant="secondary"
                onPress={openExisting}
              />
            ) : null}
          </View>
        ) : null}

        <Button
          label={saving ? 'Salvando…' : 'Adicionar à biblioteca'}
          icon="add"
          size="lg"
          onPress={submit}
          loading={saving}
          fullWidth
        />
        <Button
          label="Cancelar"
          variant="ghost"
          size="sm"
          onPress={() => router.back()}
          disabled={saving}
        />
      </ScrollView>

      <StatusPicker
        visible={statusPickerOpen}
        current={status}
        onClose={() => setStatusPickerOpen(false)}
        onSelect={(value) => {
          setStatus(value);
          setStatusPickerOpen(false);
        }}
      />
    </DetailScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 16,
  },
  intro: {
    gap: 4,
  },
  seasonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
  },
  statusBlock: {
    gap: 6,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
});
