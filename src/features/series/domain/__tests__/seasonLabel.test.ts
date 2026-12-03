import { seasonDisplayName } from '@/features/series/domain/seasonLabel';

describe('rótulo de temporada', () => {
  it('usa o nome cadastrado ou o número da temporada regular', () => {
    expect(seasonDisplayName({ seasonNumber: 2, name: 'A Queda' })).toBe('A Queda');
    expect(seasonDisplayName({ seasonNumber: 3, name: null })).toBe('Temporada 3');
    expect(seasonDisplayName({ seasonNumber: 3, name: '   ' })).toBe('Temporada 3');
  });

  it('identifica explicitamente a Temporada 0 (Especiais)', () => {
    expect(seasonDisplayName({ seasonNumber: 0, name: null })).toBe('Temporada 0 · Especiais');
    expect(seasonDisplayName({ seasonNumber: 0, name: 'Especiais' })).toBe(
      'Temporada 0 · Especiais'
    );
    expect(seasonDisplayName({ seasonNumber: 0, name: 'Temporada 0' })).toBe(
      'Temporada 0 · Especiais'
    );
  });

  it('preserva um nome próprio dado aos especiais', () => {
    expect(seasonDisplayName({ seasonNumber: 0, name: 'Bastidores' })).toBe(
      'Temporada 0 · Bastidores'
    );
  });
});
