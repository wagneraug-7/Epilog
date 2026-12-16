export interface SeasonLabelInput {
  seasonNumber: number;
  name: string | null;
}

export function seasonDisplayName(season: SeasonLabelInput): string {
  const name = season.name?.trim();
  if (season.seasonNumber !== 0) {
    return name || `Temporada ${season.seasonNumber}`;
  }
  const generic = !name || name === 'Especiais' || /^temporada\s*0$/i.test(name);
  return generic ? 'Temporada 0 · Especiais' : `Temporada 0 · ${name}`;
}
