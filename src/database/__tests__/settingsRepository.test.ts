import { createMigratedDatabase } from './support/nodeDatabase';
import type { NodeTestDatabase } from './support/nodeDatabase';
import {
  DEFAULT_LIBRARY_SORT,
  SETTINGS_KEYS,
  getLibrarySort,
  getSetting,
  setLibrarySort,
  setSetting,
} from '@/database/repositories/settingsRepository';
import { LIBRARY_SORT_OPTIONS } from '@/features/library/domain/sorting';

describe('preferência de ordenação da biblioteca', () => {
  let db: NodeTestDatabase;

  beforeEach(async () => {
    db = await createMigratedDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('usa atividade recente quando a preferência nunca foi salva', async () => {
    expect(DEFAULT_LIBRARY_SORT).toBe('recent_activity');
    expect(await getLibrarySort(db)).toBe('recent_activity');
  });

  it('persiste e lê cada opção de ordenação válida', async () => {
    for (const option of LIBRARY_SORT_OPTIONS) {
      await setLibrarySort(db, option.value);
      expect(await getLibrarySort(db)).toBe(option.value);
    }
  });

  it('salva a preferência na chave library_sort', async () => {
    await setLibrarySort(db, 'title_desc');

    expect(await getSetting(db, SETTINGS_KEYS.librarySort)).toBe('title_desc');
    expect(await getSetting(db, 'library_sort')).toBe('title_desc');
  });

  it('faz fallback seguro para valores inválidos armazenados', async () => {
    await setSetting(db, SETTINGS_KEYS.librarySort, 'ordenar_por_cor');
    expect(await getLibrarySort(db)).toBe('recent_activity');

    await setSetting(db, SETTINGS_KEYS.librarySort, '');
    expect(await getLibrarySort(db)).toBe('recent_activity');
  });
});
