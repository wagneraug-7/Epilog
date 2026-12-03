import {
  computeSeriesProgress,
  getSeasonProgress,
  isProductionFinished,
  isSeriesUpToDate,
  suggestSeriesCompletion,
} from '@/features/series/domain/progress';

const episodes = [
  { seasonNumber: 1, episodeNumber: 1, watched: true, airDate: '2020-01-01', name: 'Piloto' },
  { seasonNumber: 1, episodeNumber: 2, watched: true, airDate: '2020-01-08', name: 'Segundo' },
  { seasonNumber: 1, episodeNumber: 3, watched: false, airDate: '2020-01-15', name: 'Terceiro' },
  { seasonNumber: 2, episodeNumber: 1, watched: false, airDate: '2021-01-01', name: 'Novo começo' },
  { seasonNumber: 2, episodeNumber: 2, watched: false, airDate: '2999-01-01', name: 'Futuro' },
];

describe('progresso de séries', () => {
  it('calcula o progresso de uma temporada', () => {
    const season = getSeasonProgress(episodes, 1);
    expect(season).toMatchObject({
      seasonNumber: 1,
      totalEpisodes: 3,
      watchedEpisodes: 2,
      remainingEpisodes: 1,
    });
    expect(season.percent).toBeCloseTo(66.67, 1);
  });

  it('calcula o progresso geral considerando todas as temporadas', () => {
    const progress = computeSeriesProgress(episodes, { today: '2026-01-01' });
    expect(progress.totalEpisodes).toBe(5);
    expect(progress.watchedEpisodes).toBe(2);
    expect(progress.remainingEpisodes).toBe(3);
    expect(progress.percent).toBe(40);
    expect(progress.seasons).toHaveLength(2);
    expect(progress.isCaughtUp).toBe(false);
  });

  it('identifica o próximo episódio não assistido já exibido', () => {
    const progress = computeSeriesProgress(episodes, { today: '2026-01-01' });
    expect(progress.nextEpisode).toMatchObject({
      seasonNumber: 1,
      episodeNumber: 3,
      name: 'Terceiro',
      isFuture: false,
    });
  });

  it('prefere episódio exibido a episódio futuro', () => {
    const withFutureFirst = [
      { seasonNumber: 1, episodeNumber: 1, watched: true },
      { seasonNumber: 1, episodeNumber: 2, watched: false, airDate: '2999-12-31' },
      { seasonNumber: 1, episodeNumber: 3, watched: false, airDate: '2020-01-01' },
    ];
    const progress = computeSeriesProgress(withFutureFirst, { today: '2026-01-01' });
    expect(progress.nextEpisode?.episodeNumber).toBe(3);
    expect(progress.nextEpisode?.isFuture).toBe(false);
  });

  it('aponta episódio futuro quando todos os exibidos já foram vistos', () => {
    const allAiredWatched = [
      { seasonNumber: 1, episodeNumber: 1, watched: true, airDate: '2020-01-01' },
      { seasonNumber: 1, episodeNumber: 2, watched: false, airDate: '2999-01-01' },
    ];
    const progress = computeSeriesProgress(allAiredWatched, { today: '2026-01-01' });
    expect(progress.nextEpisode?.episodeNumber).toBe(2);
    expect(progress.nextEpisode?.isFuture).toBe(true);
    expect(progress.isCaughtUp).toBe(false);
  });

  it('marca "em dia" quando todos os episódios conhecidos foram assistidos', () => {
    const caughtUp = [
      { seasonNumber: 1, episodeNumber: 1, watched: true },
      { seasonNumber: 1, episodeNumber: 2, watched: true },
    ];
    const progress = computeSeriesProgress(caughtUp);
    expect(progress.isCaughtUp).toBe(true);
    expect(progress.nextEpisode).toBeNull();
    expect(isSeriesUpToDate('WATCHING', progress)).toBe(true);
  });

  it('não sugere conclusão de série em exibição mesmo em dia', () => {
    const caughtUp = computeSeriesProgress([
      { seasonNumber: 1, episodeNumber: 1, watched: true },
    ]);
    expect(isProductionFinished('Returning Series')).toBe(false);
    expect(suggestSeriesCompletion('Returning Series', caughtUp)).toBe(false);
    expect(isSeriesUpToDate('WATCHING', caughtUp)).toBe(true);
  });

  it('sugere conclusão apenas quando a produção encerrou e tudo foi visto', () => {
    const caughtUp = computeSeriesProgress([
      { seasonNumber: 1, episodeNumber: 1, watched: true },
    ]);
    expect(suggestSeriesCompletion('Ended', caughtUp)).toBe(true);
    expect(suggestSeriesCompletion('Canceled', caughtUp)).toBe(true);

    const partial = computeSeriesProgress([
      { seasonNumber: 1, episodeNumber: 1, watched: true },
      { seasonNumber: 1, episodeNumber: 2, watched: false },
    ]);
    expect(suggestSeriesCompletion('Ended', partial)).toBe(false);
  });

  it('não considera série sem episódios como em dia', () => {
    const progress = computeSeriesProgress([]);
    expect(progress.isCaughtUp).toBe(false);
    expect(progress.nextEpisode).toBeNull();
    expect(progress.percent).toBe(0);
  });

  it('não aplica "em dia" a séries concluídas manualmente', () => {
    const caughtUp = computeSeriesProgress([
      { seasonNumber: 1, episodeNumber: 1, watched: true },
    ]);
    expect(isSeriesUpToDate('COMPLETED', caughtUp)).toBe(false);
  });

  it('ignora especiais pendentes no total, no próximo episódio e em "em dia"', () => {
    const withSpecials = [
      { seasonNumber: 0, episodeNumber: 1, watched: false, airDate: '2010-01-01' },
      { seasonNumber: 0, episodeNumber: 2, watched: false, airDate: '2010-02-01' },
      { seasonNumber: 1, episodeNumber: 1, watched: true, airDate: '2020-01-01' },
      { seasonNumber: 1, episodeNumber: 2, watched: true, airDate: '2020-01-08' },
    ];

    const progress = computeSeriesProgress(withSpecials, { today: '2026-01-01' });
    expect(progress.totalEpisodes).toBe(2);
    expect(progress.watchedEpisodes).toBe(2);
    expect(progress.percent).toBe(100);
    expect(progress.isCaughtUp).toBe(true);
    expect(progress.nextEpisode).toBeNull();
    // Especiais não aparecem na lista de temporadas do progresso oficial.
    expect(progress.seasons.map((season) => season.seasonNumber)).toEqual([1]);
    expect(isSeriesUpToDate('WATCHING', progress)).toBe(true);
    expect(suggestSeriesCompletion('Ended', progress)).toBe(true);
  });

  it('prefere episódio regular pendente a especiais ainda não vistos', () => {
    const withSpecials = [
      { seasonNumber: 0, episodeNumber: 1, watched: false, airDate: '2010-01-01' },
      { seasonNumber: 1, episodeNumber: 1, watched: true, airDate: '2020-01-01' },
      { seasonNumber: 1, episodeNumber: 2, watched: false, airDate: '2020-01-08' },
    ];

    const progress = computeSeriesProgress(withSpecials, { today: '2026-01-01' });
    expect(progress.nextEpisode).toMatchObject({ seasonNumber: 1, episodeNumber: 2 });
    expect(progress.isCaughtUp).toBe(false);
    expect(suggestSeriesCompletion('Ended', progress)).toBe(false);
  });

  it('mantém o progresso individual da temporada 0 disponível', () => {
    const withSpecials = [
      { seasonNumber: 0, episodeNumber: 1, watched: true },
      { seasonNumber: 0, episodeNumber: 2, watched: false },
      { seasonNumber: 1, episodeNumber: 1, watched: true },
    ];

    const specials = getSeasonProgress(withSpecials, 0);
    expect(specials).toMatchObject({
      seasonNumber: 0,
      totalEpisodes: 2,
      watchedEpisodes: 1,
      remainingEpisodes: 1,
    });
    expect(computeSeriesProgress(withSpecials).isCaughtUp).toBe(true);
  });
});
