
export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

export interface BackupReadSource {
  uri: string;
  fallbackUri?: string | null;
}

export interface BackupTextReaders {
  readFile: (uri: string) => Promise<string>;
  readFetch: (uri: string) => Promise<string>;
}

export type BackupTextVia = 'file' | 'fetch';

export interface BackupTextResult {
  contents: string;
  uri: string;
  via: BackupTextVia;
}

export class BackupReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupReadError';
  }
}

export class BackupFileTooLargeError extends BackupReadError {
  constructor() {
    super('O arquivo escolhido é grande demais para ser um backup do Epilog.');
    this.name = 'BackupFileTooLargeError';
  }
}

const UNREADABLE_MESSAGE =
  'Não foi possível ler o arquivo selecionado. Verifique se o Epilog tem permissão para acessar o arquivo e tente escolhê-lo novamente.';

function uniqueUris(values: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const uris: string[] = [];
  for (const value of values) {
    const uri = value?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    uris.push(uri);
  }
  return uris;
}

export async function readBackupText(
  source: BackupReadSource,
  readers: BackupTextReaders,
  maxBytes: number = MAX_BACKUP_FILE_BYTES
): Promise<BackupTextResult> {
  const candidates = uniqueUris([source.uri, source.fallbackUri]);
  if (candidates.length === 0) {
    throw new BackupReadError('Nenhum arquivo foi selecionado.');
  }

  for (const uri of candidates) {
    for (const via of ['file', 'fetch'] as const) {
      try {
        const contents =
          via === 'file' ? await readers.readFile(uri) : await readers.readFetch(uri);

        if (!contents || contents.trim().length === 0) continue;
        if (contents.length > maxBytes) throw new BackupFileTooLargeError();
        return { contents, uri, via };
      } catch (error) {
        if (error instanceof BackupFileTooLargeError) throw error;
      }
    }
  }

  throw new BackupReadError(UNREADABLE_MESSAGE);
}
