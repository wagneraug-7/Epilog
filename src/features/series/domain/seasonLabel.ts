export interface SeasonLabelInput {
  seasonNumber: number;
  name: string | null;
}

/**
 * Rótulo de exibição de uma temporada.
 *
 * A Temporada 0 é sempre identificada de forma explícita ("Temporada 0 ·
 * Especiais", ou "Temporada 0 · <nome>" quando o TMDB traz um nome próprio).
 */
export function seasonDisplayName(season: SeasonLabelInput): string {
  const name = season.name?.trim();
  if (season.seasonNumber !== 0) {
    return name || `Temporada ${season.seasonNumber}`;
  }
  const generic = !name || name === 'Especiais' || /^temporada\s*0$/i.test(name);
  return generic ? 'Temporada 0 · Especiais' : `Temporada 0 · ${name}`;
}
