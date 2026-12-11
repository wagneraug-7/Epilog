import type { SqlExecutor } from '@/database/executor';
import {
  getExternalRecommendationsEntry,
  saveExternalRecommendations,
  type ExternalRecommendationMediaType,
} from '@/database/repositories/recommendationsRepository';
import type { TmdbClient } from '@/services/tmdb/client';
import type { TmdbSearchItem } from '@/services/tmdb/types';
import type { MediaItemWithProgress, MediaType } from '@/types/models';
import {
  collectLibraryTmdbIds,
  filterUnsavedRecommendations,
  isExternalRecommendationCacheFresh,
  sanitizeExternalRecommendations,
  selectExternalRecommendationSource,
  type ExternalRecommendationSlider,
} from './domain/externalRecommendations';

export interface LoadExternalRecommendationSliderOptions {
  db: SqlExecutor;
  client: TmdbClient;
  items: readonly MediaItemWithProgress[];
  mediaType: MediaType;
  rotationSeed: number;
  nowMs: number;
}

function cacheMediaType(mediaType: MediaType): ExternalRecommendationMediaType {
  return mediaType === 'series' ? 'tv' : 'movie';
}

/**
 * Monta um slider de recomendações externas para um tipo de mídia.
 *
 * Fluxo resiliente:
 * 1. escolhe um título concluído com nota >= 7,0 (com rotação diária);
 * 2. usa o cache fresco (24h) quando existir;
 * 3. sem cache fresco, consulta o TMDB apenas se houver chave;
 * 4. se a consulta falhar (offline), reaproveita o cache vencido;
 * 5. filtra o que já está na biblioteca e oculta o slider sem resultados.
 *
 * Nenhuma falha é propagada: a Home simplesmente não exibe o slider.
 */
export async function loadExternalRecommendationSlider({
  db,
  client,
  items,
  mediaType,
  rotationSeed,
  nowMs,
}: LoadExternalRecommendationSliderOptions): Promise<ExternalRecommendationSlider | null> {
  const source = selectExternalRecommendationSource(items, mediaType, rotationSeed);
  if (!source) return null;

  const cacheType = cacheMediaType(mediaType);
  let cached: TmdbSearchItem[] = [];
  let cacheFresh = false;

  try {
    const entry = await getExternalRecommendationsEntry<unknown>(
      db,
      cacheType,
      source.item.title
    );
    if (entry) {
      cached = sanitizeExternalRecommendations(entry.payload);
      cacheFresh = isExternalRecommendationCacheFresh(entry.updatedAt, nowMs);
    }
  } catch {
    // Cache ilegível não impede uma nova consulta.
  }

  let recommendations: TmdbSearchItem[] = cacheFresh ? cached : [];

  if (!cacheFresh) {
    let hasApiKey = false;
    try {
      hasApiKey = await client.hasApiKey();
    } catch {
      hasApiKey = false;
    }

    if (hasApiKey) {
      try {
        const fetched = await client.getRecommendations(source.tmdbId, mediaType);
        recommendations = sanitizeExternalRecommendations(fetched);
        try {
          await saveExternalRecommendations(
            db,
            cacheType,
            source.item.title,
            recommendations
          );
        } catch {
          // Falha ao gravar o cache não impede exibir o resultado desta sessão.
        }
      } catch {
        // Offline ou erro do TMDB: usa o cache vencido quando existir.
        recommendations = cached;
      }
    } else {
      recommendations = cached;
    }
  }

  const filtered = filterUnsavedRecommendations(
    recommendations,
    collectLibraryTmdbIds(items)
  );
  if (filtered.length === 0) return null;

  return {
    mediaType,
    sourceTitle: source.item.title,
    items: filtered,
  };
}
