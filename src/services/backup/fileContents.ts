/**
 * Leitura resiliente do arquivo de backup escolhido pelo usuário.
 *
 * No Android o seletor devolve uma URI `content://` do SAF (Storage Access
 * Framework). Mesmo com `copyToCacheDirectory: true`, alguns provedores
 * continuam entregando a URI original, e o `File` do expo-file-system pode não
 * ter permissão de leitura direta. Por isso a leitura tenta, em ordem:
 *
 * 1. `File(uri).text()` na URI preferida (a cópia em cache, quando existir);
 * 2. `fetch(uri).text()` na mesma URI, como plano B;
 * 3. o mesmo par na URI alternativa, quando informada.
 *
 * Todo o módulo é livre de dependências nativas para poder ser testado no Node.
 */

/** Evita carregar arquivos gigantes na memória por engano. */
export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

export interface BackupReadSource {
  /** URI preferida: a cópia em cache criada por `copyToCacheDirectory: true`. */
  uri: string;
  /** URI alternativa tentada se a preferida falhar (ex.: `content://` original). */
  fallbackUri?: string | null;
}

export interface BackupTextReaders {
  /** Leitor direto do expo-file-system (`new File(uri).text()`). */
  readFile: (uri: string) => Promise<string>;
  /** Leitor alternativo via `fetch` (funciona com `file://` e alguns `content://`). */
  readFetch: (uri: string) => Promise<string>;
}

export type BackupTextVia = 'file' | 'fetch';

export interface BackupTextResult {
  contents: string;
  /** URI que respondeu com sucesso. */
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

/**
 * Lê o texto do backup tentando a URI preferida e, depois, a alternativa.
 *
 * Arquivos vazios são descartados e o próximo leitor é testado. Conteúdo acima
 * de `maxBytes` interrompe a leitura imediatamente com
 * `BackupFileTooLargeError`.
 */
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
        // Falha de permissão/SAF nesta fonte: tenta o próximo leitor/URI.
      }
    }
  }

  throw new BackupReadError(UNREADABLE_MESSAGE);
}
