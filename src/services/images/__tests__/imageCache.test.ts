import {
  clearImageCache,
  getCachedImageUri,
  getImageCacheStats,
  imageCacheFileName,
} from '@/services/images/imageCache';

/**
 * Mock em memória do `expo-file-system` (API `File`/`Directory`/`Paths`).
 * Cobre apenas o que o cache de imagens usa, incluindo um download que
 * escreve bytes parciais antes de falhar (para testar a limpeza).
 */
jest.mock('expo-file-system', () => {
  const store = new Map<string, { kind: 'dir' } | { kind: 'file'; bytes: Uint8Array }>();
  const downloadCalls: string[] = [];
  const failingDownloads = new Set<string>();
  const DEFAULT_BYTES = 1024;

  const normalize = (uri: string) => (uri.endsWith('/') ? uri.slice(0, -1) : uri);

  function parentOf(key: string): string | null {
    const index = key.lastIndexOf('/');
    return index > 'file:///'.length ? key.slice(0, index) : null;
  }

  function ensureDirectory(key: string): void {
    const normalized = normalize(key);
    if (store.get(normalized)?.kind === 'dir') return;
    const parent = parentOf(normalized);
    if (parent) ensureDirectory(parent);
    store.set(normalized, { kind: 'dir' });
  }

  function partToUri(part: unknown): string {
    if (typeof part === 'string') return part;
    if (part && typeof part === 'object' && 'uri' in part && typeof part.uri === 'string') {
      return part.uri;
    }
    throw new Error('Parte de caminho inválida no mock de expo-file-system.');
  }

  function joinParts(parts: unknown[]): string {
    return parts.reduce<string>((result, part) => {
      const value = partToUri(part);
      if (!result) return value;
      return `${result.replace(/\/+$/, '')}/${value.replace(/^\/+/, '')}`;
    }, '');
  }

  class Directory {
    readonly uri: string;

    constructor(...parts: unknown[]) {
      this.uri = joinParts(parts);
    }

    private get key() {
      return normalize(this.uri);
    }

    get exists() {
      return store.get(this.key)?.kind === 'dir';
    }

    create(options: { intermediates?: boolean; idempotent?: boolean } = {}) {
      if (this.exists) {
        if (!options.idempotent) throw new Error('Directory already exists');
        return;
      }
      const parent = parentOf(this.key);
      if (!options.intermediates && parent && store.get(parent)?.kind !== 'dir') {
        throw new Error('Parent directory does not exist');
      }
      ensureDirectory(this.key);
    }

    delete() {
      if (!this.exists) return;
      const prefix = `${this.key}/`;
      for (const key of [...store.keys()]) {
        if (key === this.key || key.startsWith(prefix)) store.delete(key);
      }
    }

    list(): (File | Directory)[] {
      if (!this.exists) throw new Error('Directory does not exist');
      const prefix = `${this.key}/`;
      const entries: (File | Directory)[] = [];
      for (const [key, entry] of store) {
        if (!key.startsWith(prefix)) continue;
        if (key.slice(prefix.length).includes('/')) continue;
        entries.push(entry.kind === 'file' ? new File(key) : new Directory(key));
      }
      return entries;
    }
  }

  class File {
    readonly uri: string;

    constructor(...parts: unknown[]) {
      this.uri = joinParts(parts);
    }

    private get key() {
      return normalize(this.uri);
    }

    get exists() {
      return store.get(this.key)?.kind === 'file';
    }

    get size() {
      const entry = store.get(this.key);
      return entry?.kind === 'file' ? entry.bytes.length : 0;
    }

    write(bytes: Uint8Array) {
      const parent = parentOf(this.key);
      if (parent) ensureDirectory(parent);
      store.set(this.key, { kind: 'file', bytes });
    }

    delete() {
      if (!this.exists) return;
      store.delete(this.key);
    }

    static async downloadFileAsync(
      url: string,
      destination: File | Directory,
      _options?: { idempotent?: boolean }
    ) {
      downloadCalls.push(url);
      const target =
        destination instanceof File
          ? destination
          : new File(destination, imageCacheFileNameFallback(url));

      if (failingDownloads.has(url)) {
        // Simula um arquivo parcial gravado antes da falha de rede.
        target.write(new Uint8Array([1, 2, 3]));
        throw new Error('Falha de rede simulada');
      }

      target.write(new Uint8Array(DEFAULT_BYTES));
      return target;
    }
  }

  // O mock não conhece o serviço real; usa a URL para o nome de destino.
  function imageCacheFileNameFallback(url: string): string {
    return `${url.replace(/[^a-z0-9]/gi, '').slice(-24)}.jpg`;
  }

  const Paths = {
    get cache() {
      return new Directory('file:///mock/cache');
    },
    get document() {
      return new Directory('file:///mock/document');
    },
    get bundle() {
      return new Directory('file:///mock/bundle');
    },
  };

  function seed() {
    store.set('file:///mock/cache', { kind: 'dir' });
    store.set('file:///mock/document', { kind: 'dir' });
    store.set('file:///mock/bundle', { kind: 'dir' });
  }

  seed();

  return {
    Paths,
    File,
    Directory,
    __reset() {
      store.clear();
      downloadCalls.length = 0;
      failingDownloads.clear();
      seed();
    },
    __failDownload(url: string, fail = true) {
      if (fail) failingDownloads.add(url);
      else failingDownloads.delete(url);
    },
    get __downloadCalls() {
      return downloadCalls;
    },
  };
});

interface FileSystemMock {
  __reset: () => void;
  __failDownload: (url: string, fail?: boolean) => void;
  readonly __downloadCalls: string[];
}

const fs = jest.requireMock('expo-file-system') as unknown as FileSystemMock;

const POSTER_URL = 'https://image.tmdb.org/t/p/w342/poster.jpg';
const STILL_URL = 'https://image.tmdb.org/t/p/w300/still.png';

describe('cache de imagens', () => {
  beforeEach(() => {
    fs.__reset();
  });

  it('baixa no cache miss e reutiliza o arquivo no cache hit', async () => {
    const localUri = await getCachedImageUri(POSTER_URL);

    expect(localUri).toBe(`file:///mock/cache/epilog-images/${imageCacheFileName(POSTER_URL)}`);
    expect(localUri.endsWith('.jpg')).toBe(true);
    expect(fs.__downloadCalls).toEqual([POSTER_URL]);
    expect(await getImageCacheStats()).toEqual({ fileCount: 1, totalBytes: 1024 });

    const cachedUri = await getCachedImageUri(POSTER_URL);
    expect(cachedUri).toBe(localUri);
    // Cache hit não dispara um novo download.
    expect(fs.__downloadCalls).toEqual([POSTER_URL]);
  });

  it('deduplica chamadas simultâneas para a mesma URL', async () => {
    const [first, second, third] = await Promise.all([
      getCachedImageUri(POSTER_URL),
      getCachedImageUri(POSTER_URL),
      getCachedImageUri(POSTER_URL),
    ]);

    expect(first).toBe(second);
    expect(second).toBe(third);
    expect(fs.__downloadCalls).toEqual([POSTER_URL]);
    expect(await getImageCacheStats()).toEqual({ fileCount: 1, totalBytes: 1024 });
  });

  it('remove o arquivo parcial quando o download falha e não trava a próxima tentativa', async () => {
    fs.__failDownload(POSTER_URL);

    await expect(getCachedImageUri(POSTER_URL)).rejects.toThrow(/não foi possível baixar/i);

    // Nada parcial ficou no disco.
    expect(await getImageCacheStats()).toEqual({ fileCount: 0, totalBytes: 0 });

    // A URL não fica "envenenada": após a rede voltar, o download funciona.
    fs.__failDownload(POSTER_URL, false);
    const localUri = await getCachedImageUri(POSTER_URL);
    expect(localUri).toContain(imageCacheFileName(POSTER_URL));
    expect(await getImageCacheStats()).toEqual({ fileCount: 1, totalBytes: 1024 });
  });

  it('devolve URIs não remotas sem tocar no cache', async () => {
    const localUri = 'file:///mock/document/foto.jpg';
    await expect(getCachedImageUri(localUri)).resolves.toBe(localUri);
    expect(fs.__downloadCalls).toHaveLength(0);
  });

  it('calcula estatísticas e limpa o cache recriando o diretório', async () => {
    const poster = await getCachedImageUri(POSTER_URL);
    await getCachedImageUri(STILL_URL);

    expect(await getImageCacheStats()).toEqual({ fileCount: 2, totalBytes: 2048 });

    await clearImageCache();
    expect(await getImageCacheStats()).toEqual({ fileCount: 0, totalBytes: 0 });

    // O diretório continua utilizável depois da limpeza.
    await expect(getCachedImageUri(POSTER_URL)).resolves.toBe(poster);
    expect(await getImageCacheStats()).toEqual({ fileCount: 1, totalBytes: 1024 });
  });

  it('gera nomes determinísticos, distintos e com extensão segura', () => {
    expect(imageCacheFileName(POSTER_URL)).toMatch(/^[0-9a-f]{16}\.jpg$/);
    expect(imageCacheFileName(POSTER_URL)).toBe(imageCacheFileName(POSTER_URL));
    expect(imageCacheFileName(POSTER_URL)).not.toBe(imageCacheFileName(STILL_URL));
    expect(imageCacheFileName(STILL_URL)).toMatch(/\.png$/);
    expect(imageCacheFileName('https://image.tmdb.org/t/p/w342/sem-extensao')).toMatch(
      /\.jpg$/
    );
  });
});
