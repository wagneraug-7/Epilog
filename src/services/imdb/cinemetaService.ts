import type { MediaType } from '@/types/models';

const CINEMETA_BASE_URL = 'https://v3-cinemeta.strem.io';
const DEFAULT_TIMEOUT_MS = 4_000;

export interface FetchImdbRatingOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Normaliza a nota IMDb devolvida pelo Cinemeta.
 *
 * Aceita `número` ou `string` (o serviço costuma devolver texto), arredonda para
 * uma casa decimal e descarta valores fora da faixa 0,1–10,0 ou não numéricos
 * (como `"N/A"`).
 */
export function normalizeImdbRating(value: unknown): number | null {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.trim())
        : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed * 10) / 10;
  return rounded >= 0.1 && rounded <= 10.0 ? rounded : null;
}

/**
 * Busca a nota IMDb de um título pelo Cinemeta (Stremio).
 *
 * A consulta é estritamente opcional: qualquer falha de rede, timeout ou
 * resposta inesperada retorna `null` sem interromper importação ou atualização
 * de metadados.
 */
export async function fetchImdbRating(
  imdbId: string | null | undefined,
  mediaType: MediaType,
  options: FetchImdbRatingOptions = {}
): Promise<number | null> {
  const id = imdbId?.trim();
  if (!id || !id.startsWith('tt')) return null;

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(
      `${CINEMETA_BASE_URL}/meta/${mediaType}/${id}.json`,
      { signal: controller.signal }
    );
    if (!response.ok) return null;

    const data = (await response.json()) as
      | { meta?: { imdbRating?: unknown } | null }
      | null;
    return normalizeImdbRating(data?.meta?.imdbRating);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
