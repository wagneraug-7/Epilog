import {
  formatBrDateInput,
  formatDate,
  formatDateTime,
  formatRelativeDate,
  formatRuntime,
  formatShortDate,
  formatYear,
  isEpisodeAired,
  isValidDateInput,
  nowIso,
  parseBrDateToIso,
  parseBrDateToIsoDate,
  plural,
  toIsoDate,
  todayIsoDate,
} from '@/utils/date';

describe('formatação de datas', () => {
  it('formata datas completas, curtas e com horário', () => {
    expect(formatDate('2024-03-05')).toBe('05/03/2024');
    expect(formatShortDate('2024-03-05')).toBe('05 mar 2024');
    expect(formatDateTime('2024-03-05T14:30:00')).toBe('05/03/2024 às 14:30');
    expect(formatYear(1999)).toBe('1999');
  });

  it('retorna travessão para datas ausentes ou inválidas', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('data inválida')).toBe('—');
    expect(formatShortDate(null)).toBe('—');
    expect(formatDateTime(null)).toBe('—');
    expect(formatYear(null)).toBe('—');
    expect(formatYear(0)).toBe('—');
    expect(formatBrDateInput(null)).toBe('');
  });

  it('converte uma data para o campo DD/MM/AAAA', () => {
    expect(formatBrDateInput('2024-03-05')).toBe('05/03/2024');
    expect(formatBrDateInput('2024-03-05T23:10:00')).toBe('05/03/2024');
  });

  it('formata durações e plurais', () => {
    expect(formatRuntime(null)).toBe('—');
    expect(formatRuntime(0)).toBe('—');
    expect(formatRuntime(45)).toBe('45 min');
    expect(formatRuntime(60)).toBe('1 h');
    expect(formatRuntime(135)).toBe('2 h 15 min');
    expect(plural(1, 'filme', 'filmes')).toBe('1 filme');
    expect(plural(3, 'filme', 'filmes')).toBe('3 filmes');
  });
});

describe('parsing de datas DD/MM/AAAA', () => {
  it('converte DD/MM/AAAA em timestamp ISO ao meio-dia local', () => {
    const iso = parseBrDateToIso('05/03/2024');

    expect(iso).not.toBeNull();
    expect(new Date(iso!).getHours()).toBe(12);
    expect(toIsoDate(new Date(iso!))).toBe('2024-03-05');
    expect(formatBrDateInput(iso)).toBe('05/03/2024');
  });

  it('converte DD/MM/AAAA em data de calendário para o TMDB', () => {
    expect(parseBrDateToIsoDate('05/03/2024')).toBe('2024-03-05');
    expect(parseBrDateToIsoDate('29/02/2024')).toBe('2024-02-29');
  });

  it('aceita 29 de fevereiro apenas em anos bissextos', () => {
    expect(parseBrDateToIso('29/02/2024')).not.toBeNull();
    expect(parseBrDateToIso('29/02/2023')).toBeNull();
    expect(parseBrDateToIsoDate('29/02/2023')).toBeNull();
  });

  it('rejeita formatos e datas inválidas', () => {
    const invalid = [
      '',
      '5/3/2024',
      '05/03/24',
      '2024-03-05',
      '31/02/2024',
      '00/01/2024',
      '01/00/2024',
      '01/13/2024',
      '32/01/2024',
      'texto',
    ];

    for (const value of invalid) {
      expect(parseBrDateToIso(value)).toBeNull();
      expect(parseBrDateToIsoDate(value)).toBeNull();
      expect(isValidDateInput(value)).toBe(false);
    }
    expect(isValidDateInput('05/03/2024')).toBe(true);
  });
});

describe('hoje e exibição de episódios', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 2, 15, 30, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('calcula a data de hoje no fuso local', () => {
    expect(todayIsoDate()).toBe('2026-12-02');
    expect(nowIso()).toBe(new Date(2026, 11, 2, 15, 30, 0, 0).toISOString());
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('considera exibido o episódio cuja data é hoje ou passada', () => {
    expect(isEpisodeAired({ airDate: '2026-12-02' })).toBe(true);
    expect(isEpisodeAired({ airDate: '2020-01-01' })).toBe(true);
    expect(isEpisodeAired({ airDate: '2026-12-03' })).toBe(false);
    expect(isEpisodeAired({ airDate: '2999-01-01' }, '2026-12-02')).toBe(false);
  });

  it('considera exibido quando não há data ou quando só há releaseDate', () => {
    expect(isEpisodeAired({ airDate: null })).toBe(true);
    expect(isEpisodeAired({})).toBe(true);
    expect(isEpisodeAired({ releaseDate: '2026-12-02' })).toBe(true);
    expect(isEpisodeAired({ releaseDate: '2999-01-01' })).toBe(false);
  });
});

describe('tempo relativo', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 2, 12, 0, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('rotula hoje, ontem e os últimos 30 dias', () => {
    expect(formatRelativeDate('2026-12-02T10:00:00')).toBe('Hoje');
    expect(formatRelativeDate('2026-12-01T23:00:00')).toBe('Ontem');
    expect(formatRelativeDate('2026-11-27T10:00:00')).toBe('há 5 dias');
    expect(formatRelativeDate('2026-11-29T10:00:00')).toBe('há 3 dias');
  });

  it('usa a data completa para períodos mais antigos', () => {
    const fortyDaysAgo = new Date(2026, 11, 2 - 40, 12, 0, 0, 0).toISOString();
    expect(formatRelativeDate(fortyDaysAgo)).toBe(formatDate(fortyDaysAgo));
  });

  it('retorna travessão para valores ausentes ou inválidos', () => {
    expect(formatRelativeDate(null)).toBe('—');
    expect(formatRelativeDate('data inválida')).toBe('—');
  });
});
