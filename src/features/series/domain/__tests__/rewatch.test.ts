import {
  canStartSeriesRewatch,
  hasCompletedRewatchCycle,
  isRewatchActive,
  rewatchBadgeLabel,
  rewatchCountLabel,
} from '@/features/series/domain/rewatch';

describe('regras de rewatch de séries', () => {
  it('libera reassistir apenas séries concluídas ou com ciclos anteriores', () => {
    expect(
      canStartSeriesRewatch({ mediaType: 'series', status: 'COMPLETED', rewatchCount: 0 })
    ).toBe(true);
    expect(
      canStartSeriesRewatch({ mediaType: 'series', status: 'PAUSED', rewatchCount: 2 })
    ).toBe(true);
    expect(
      canStartSeriesRewatch({ mediaType: 'series', status: 'PLANNED', rewatchCount: 1 })
    ).toBe(true);
  });

  it('bloqueia reassistir filmes, séries em andamento e ciclos já ativos', () => {
    expect(
      canStartSeriesRewatch({ mediaType: 'movie', status: 'COMPLETED', rewatchCount: 0 })
    ).toBe(false);
    expect(
      canStartSeriesRewatch({ mediaType: 'series', status: 'WATCHING', rewatchCount: 0 })
    ).toBe(false);
    expect(
      canStartSeriesRewatch({ mediaType: 'series', status: 'REWATCHING', rewatchCount: 1 })
    ).toBe(false);
  });

  it('identifica o status ativo de rewatch', () => {
    expect(isRewatchActive('REWATCHING')).toBe(true);
    expect(isRewatchActive('COMPLETED')).toBe(false);
  });

  it('monta o selo de rewatch conforme status e contador', () => {
    expect(rewatchBadgeLabel('REWATCHING', 0)).toBe('Reassistindo');
    expect(rewatchBadgeLabel('REWATCHING', 3)).toBe('Reassistindo');
    expect(rewatchBadgeLabel('COMPLETED', 1)).toBe('↻ 1x');
    expect(rewatchBadgeLabel('COMPLETED', 4)).toBe('↻ 4x');
    expect(rewatchBadgeLabel('COMPLETED', 0)).toBeNull();
  });

  it('descreve o total de ciclos concluídos', () => {
    expect(rewatchCountLabel(0)).toBe('Nenhum ciclo concluído');
    expect(rewatchCountLabel(1)).toBe('1 ciclo concluído');
    expect(rewatchCountLabel(3)).toBe('3 ciclos concluídos');
  });

  it('detecta a conclusão do ciclo pelo progresso dos episódios', () => {
    expect(
      hasCompletedRewatchCycle('REWATCHING', { totalEpisodes: 4, watchedEpisodes: 4 })
    ).toBe(true);
    expect(
      hasCompletedRewatchCycle('REWATCHING', { totalEpisodes: 4, watchedEpisodes: 3 })
    ).toBe(false);
    expect(
      hasCompletedRewatchCycle('WATCHING', { totalEpisodes: 4, watchedEpisodes: 4 })
    ).toBe(false);
    expect(
      hasCompletedRewatchCycle('REWATCHING', { totalEpisodes: 0, watchedEpisodes: 0 })
    ).toBe(false);
  });
});
