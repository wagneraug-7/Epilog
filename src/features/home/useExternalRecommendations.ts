import { useEffect, useState } from 'react';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import type { MediaItemWithProgress } from '@/types/models';
import { dailyRotationSeed } from './domain/externalRecommendations';
import { loadExternalRecommendationSlider } from './externalRecommendations';
import type { ExternalRecommendationSlider } from './domain/externalRecommendations';

export interface ExternalRecommendationSliders {
  series: ExternalRecommendationSlider | null;
  movie: ExternalRecommendationSlider | null;
}

const EMPTY: ExternalRecommendationSliders = { series: null, movie: null };

/**
 * Carrega os dois sliders de recomendações externas sem bloquear a Home.
 *
 * Enquanto as consultas acontecem (ou quando não há cache nem chave), os
 * sliders permanecem ocultos. A rotação é diária e cada tipo usa uma semente
 * levemente diferente para não variar sempre no mesmo dia.
 */
export function useExternalRecommendations(
  items: readonly MediaItemWithProgress[]
): ExternalRecommendationSliders {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const [sliders, setSliders] = useState<ExternalRecommendationSliders>(EMPTY);

  useEffect(() => {
    let active = true;
    const nowMs = Date.now();
    const seed = dailyRotationSeed(nowMs);

    void (async () => {
      const [series, movie] = await Promise.all([
        loadExternalRecommendationSlider({
          db,
          client,
          items,
          mediaType: 'series',
          rotationSeed: seed,
          nowMs,
        }),
        loadExternalRecommendationSlider({
          db,
          client,
          items,
          mediaType: 'movie',
          rotationSeed: seed + 1,
          nowMs,
        }),
      ]);

      if (!active) return;
      setSliders({ series, movie });
    })();

    return () => {
      active = false;
    };
  }, [client, db, items]);

  return sliders;
}
