import { formatWatchDuration, tmdbPosterUrl, tmdbStillUrl } from '@/utils/format';

describe('URLs de imagem do TMDB', () => {
  it('monta a URL de pôster com o tamanho padrão', () => {
    expect(tmdbPosterUrl('/abc.jpg')).toBe('https://image.tmdb.org/t/p/w342/abc.jpg');
    expect(tmdbPosterUrl('abc.jpg', 'w185')).toBe('https://image.tmdb.org/t/p/w185/abc.jpg');
  });

  it('monta a URL de still vertical/horizontal com o tamanho padrão', () => {
    expect(tmdbStillUrl('/still.jpg')).toBe('https://image.tmdb.org/t/p/w300/still.jpg');
    expect(tmdbStillUrl('/still.jpg', 'w780')).toBe(
      'https://image.tmdb.org/t/p/w780/still.jpg'
    );
  });

  it('retorna null quando o caminho está vazio', () => {
    expect(tmdbStillUrl(null)).toBeNull();
    expect(tmdbStillUrl(undefined)).toBeNull();
    expect(tmdbStillUrl('')).toBeNull();
    expect(tmdbPosterUrl(null)).toBeNull();
  });

  it('preserva URLs absolutas já prontas', () => {
    expect(tmdbStillUrl('https://cdn.local/still.jpg')).toBe('https://cdn.local/still.jpg');
    expect(tmdbPosterUrl('http://cdn.local/poster.jpg')).toBe('http://cdn.local/poster.jpg');
  });
});

describe('formatação de tempo assistido', () => {
  it('formata minutos, horas e dias em pt-BR', () => {
    expect(formatWatchDuration(0)).toBe('0 min');
    expect(formatWatchDuration(45)).toBe('45 min');
    expect(formatWatchDuration(59)).toBe('59 min');
    expect(formatWatchDuration(60)).toBe('1h');
    expect(formatWatchDuration(750)).toBe('12h 30min');
    expect(formatWatchDuration(1439)).toBe('23h 59min');
    expect(formatWatchDuration(1440)).toBe('1d');
    expect(formatWatchDuration(5160)).toBe('3d 14h');
  });

  it('arredonda minutos fracionados', () => {
    expect(formatWatchDuration(59.6)).toBe('1h');
    expect(formatWatchDuration(719.6)).toBe('12h');
  });

  it('trata durações inválidas ou negativas como zero', () => {
    expect(formatWatchDuration(-10)).toBe('0 min');
    expect(formatWatchDuration(Number.NaN)).toBe('0 min');
    expect(formatWatchDuration(Number.POSITIVE_INFINITY)).toBe('0 min');
    expect(formatWatchDuration(Number.NEGATIVE_INFINITY)).toBe('0 min');
  });
});
