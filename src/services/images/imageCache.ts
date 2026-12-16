import { Directory, File, Paths } from 'expo-file-system';

const CACHE_DIRECTORY_NAME = 'epilog-images';

const inFlight = new Map<string, Promise<string>>();

export interface ImageCacheStats {
  fileCount: number;
  totalBytes: number;
}

function cacheDirectory(): Directory {
  return new Directory(Paths.cache, CACHE_DIRECTORY_NAME);
}

export function ensureImageCacheDirectory(): Directory {
  const directory = cacheDirectory();
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

export function isRemoteImageUrl(uri: string): boolean {
  return /^https?:\/\//i.test(uri);
}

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

export function imageCacheFileName(remoteUrl: string): string {
  return `${stableHash(remoteUrl)}.${extensionFor(remoteUrl)}`;
}

function safeDeleteFile(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
  }
}

async function downloadToCache(remoteUrl: string): Promise<string> {
  const directory = ensureImageCacheDirectory();
  const file = new File(directory, imageCacheFileName(remoteUrl));

  if (file.exists && file.size > 0) {
    return file.uri;
  }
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
    return { fileCount: 0, totalBytes: 0 };
  }
}

export async function clearImageCache(): Promise<void> {
  const directory = cacheDirectory();
  if (directory.exists) {
    try {
      directory.delete();
    } catch {
    }
  }
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
}
