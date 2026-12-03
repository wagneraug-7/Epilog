import { Directory, File, Paths } from 'expo-file-system';

/**
 * Cache persistente de imagens do TMDB em disco.
 *
 * Todas as imagens ficam em `Paths.cache/epilog-images/`, dentro do diretório
 * de cache do app (pode ser limpo pelo sistema operacional sob pressão de
 * armazenamento — o download é refeito na próxima exibição).
 *
 * Regras principais:
 * - O nome do arquivo deriva de um hash estável da URL remota + extensão.
 * - Downloads simultâneos da mesma URL são deduplicados (`inFlight`).
 * - Arquivos parciais são removidos em caso de falha; o erro é propagado para
 *   a UI decidir exibir o fallback visual.
 */

const CACHE_DIRECTORY_NAME = 'epilog-images';

/** Downloads/promessas em andamento, por URL remota. */
const inFlight = new Map<string, Promise<string>>();

export interface ImageCacheStats {
  fileCount: number;
  totalBytes: number;
}

function cacheDirectory(): Directory {
  return new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
}

/** Garante que o diretório de cache exista e devolve a referência. */
export function ensureImageCacheDirectory(): Directory {
  const directory = cacheDirectory();
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

/** `true` para URLs remotas que devem passar pelo cache local. */
export function isRemoteImageUrl(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}

/**
 * Hash determinístico (dois acumuladores FNV-1a/Murmur) para gerar nomes de
 * arquivo estáveis e seguros sem dependências externas.
 */
function stableHash(value: string): string {
  let first = 0x811c9dc5;
  let second = 0x01000193;

  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first ^= code;
    first = Math.imul(first, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
    second ^= second >>> 13;
  }

  return (
    (first >>> 0).toString(16).padStart(8, '0') +
    (second >>> 0).toString(16).padStart(8, '0')
  );
}

/** Extensão segura derivada da URL (padrão `.jpg`). */
function extensionFor(url: string): string {
  const match = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(url);
  const extension = match?.[1]?.toLowerCase();
  switch (extension) {
    case 'png':
    case 'webp':
    case 'gif':
      return extension;
    case 'jpg':
    case 'jpeg':
      return 'jpg';
    default:
      return 'jpg';
  }
}

/** Nome de arquivo determinístico para uma URL remota. */
export function imageCacheFileName(remoteUrl: string): string {
  return `${stableHash(remoteUrl)}.${extensionFor(remoteUrl)}`;
}

function safeDeleteFile(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    // Arquivo parcial pode estar bloqueado pelo SO; ignoramos para não
    // mascarar o erro original do download.
  }
}

async function downloadToCache(remoteUrl: string): Promise<string> {
  const directory = ensureImageCacheDirectory();
  const file = new File(directory, imageCacheFileName(remoteUrl));

  // Cache hit: só considera válido se o arquivo tem conteúdo.
  if (file.exists && file.size > 0) {
    return file.uri;
  }
  // Arquivo vazio/corrompido de uma tentativa anterior: remove antes de baixar.
  safeDeleteFile(file);

  try {
    const downloaded = await File.downloadFileAsync(remoteUrl, file, { idempotent: true });
    const resolved = downloaded ?? file;
    if (!resolved.exists || resolved.size <= 0) {
      safeDeleteFile(resolved);
      throw new Error('A imagem baixada está vazia.');
    }
    return resolved.uri;
  } catch (cause) {
    safeDeleteFile(file);
    const detail = cause instanceof Error && cause.message ? ` (${cause.message})` : '';
    throw new Error(`Não foi possível baixar a imagem${detail}.`);
  }
}

/**
 * Resolve a URI local de uma imagem remota, baixando-a na primeira exibição.
 *
 * - URLs não remotas (`file://`, `data:`, vazias) são devolvidas sem alteração.
 * - Chamadas concorrentes para a mesma URL compartilham a mesma promessa.
 * - Em caso de falha, o arquivo parcial é removido e a promessa rejeita.
 */
export async function getCachedImageUri(remoteUrl: string): Promise<string> {
  if (!remoteUrl) {
    throw new Error('URL de imagem vazia.');
  }
  if (!isRemoteImageUrl(remoteUrl)) {
    return remoteUrl;
  }

  const pending = inFlight.get(remoteUrl);
  if (pending) return pending;

  const tracked = downloadToCache(remoteUrl).then(
    (localUri) => {
      inFlight.delete(remoteUrl);
      return localUri;
    },
    (error: unknown) => {
      inFlight.delete(remoteUrl);
      throw error;
    }
  );

  inFlight.set(remoteUrl, tracked);
  return tracked;
}

/** Quantidade de arquivos e espaço total ocupado pelo cache de imagens. */
export async function getImageCacheStats(): Promise<ImageCacheStats> {
  try {
    const directory = cacheDirectory();
    if (!directory.exists) {
      return { fileCount: 0, totalBytes: 0 };
    }

    let fileCount = 0;
    let totalBytes = 0;
    for (const entry of directory.list()) {
      if (entry instanceof File) {
        fileCount += 1;
        totalBytes += entry.size;
      }
    }

    return { fileCount, totalBytes };
  } catch {
    // Sem acesso ao diretório (ex.: plataforma sem filesystem) reportamos vazio
    // em vez de quebrar a tela de configurações.
    return { fileCount: 0, totalBytes: 0 };
  }
}

/** Apaga todos os arquivos do cache e recria o diretório limpo. */
export async function clearImageCache(): Promise<void> {
  const directory = cacheDirectory();
  if (directory.exists) {
    try {
      directory.delete();
    } catch {
      // Mesmo se algum arquivo estiver bloqueado, tentamos recriar abaixo.
    }
  }
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
}
