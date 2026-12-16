import {
  LIBRARY_TABS,
  STATUS_LABELS,
  STATUS_ORDER,
  productionStatusLabel,
  statusLabel,
} from '@/features/library/domain/status';
import { LIBRARY_STATUSES } from '@/types/models';

describe('rótulos e ordem de status', () => {
  it('mapeia todos os status suportados em STATUS_LABELS', () => {
    expect(STATUS_LABELS).toEqual({
      PLANNED: 'Quero assistir',
      WATCHING: 'Assistindo',
      COMPLETED: 'Concluído',
      PAUSED: 'Pausado',
      DROPPED: 'Abandonado',
      REWATCHING: 'Reassistindo',
    });
    expect(Object.keys(STATUS_LABELS).sort()).toEqual([...LIBRARY_STATUSES].sort());
    expect(statusLabel('COMPLETED')).toBe('Concluído');
  });

  it('mantém STATUS_ORDER completo e sem duplicatas', () => {
    expect(STATUS_ORDER).toEqual([
      'PLANNED',
      'WATCHING',
      'PAUSED',
      'COMPLETED',
      'REWATCHING',
      'DROPPED',
    ]);
    expect(new Set(STATUS_ORDER).size).toBe(STATUS_ORDER.length);
    expect([...STATUS_ORDER].sort()).toEqual([...LIBRARY_STATUSES].sort());
  });

  it('define as abas da Biblioteca com chaves únicas e rótulos preenchidos', () => {
    expect(LIBRARY_TABS.map((tab) => tab.key)).toEqual([
      'all',
      'movies',
      'series',
      'watching',
      'planned',
      'completed',
      'rewatching',
      'paused',
      'dropped',
    ]);
    expect(new Set(LIBRARY_TABS.map((tab) => tab.key)).size).toBe(LIBRARY_TABS.length);
    expect(LIBRARY_TABS.every((tab) => tab.label.trim().length > 0)).toBe(true);
    expect(LIBRARY_TABS.find((tab) => tab.key === 'planned')?.label).toBe(
      'Quero assistir'
    );
    expect(LIBRARY_TABS.find((tab) => tab.key === 'dropped')?.label).toBe(
      'Abandonados'
    );
  });
});

describe('rótulo do status de produção do TMDB', () => {
  it('traduz os valores conhecidos', () => {
    expect(productionStatusLabel('Returning Series')).toBe('Em exibição');
    expect(productionStatusLabel('ended')).toBe('Encerrada');
    expect(productionStatusLabel('CANCELED')).toBe('Cancelada');
    expect(productionStatusLabel('cancelled')).toBe('Cancelada');
    expect(productionStatusLabel('in production')).toBe('Em produção');
    expect(productionStatusLabel('planned')).toBe('Planejada');
    expect(productionStatusLabel('pilot')).toBe('Piloto');
  });

  it('normaliza espaços e maiúsculas antes de traduzir', () => {
    expect(productionStatusLabel('  Returning Series  ')).toBe('Em exibição');
    expect(productionStatusLabel('ENDED')).toBe('Encerrada');
  });

  it('preserva valores desconhecidos', () => {
    expect(productionStatusLabel('Rumored')).toBe('Rumored');
    expect(productionStatusLabel('Em exibição')).toBe('Em exibição');
  });

  it('retorna null para status nulo, vazio ou indefinido', () => {
    expect(productionStatusLabel(null)).toBeNull();
    expect(productionStatusLabel(undefined)).toBeNull();
    expect(productionStatusLabel('')).toBeNull();
  });
});
