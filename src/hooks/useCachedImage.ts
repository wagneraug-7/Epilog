import { useEffect, useState } from 'react';

import { getCachedImageUri, isRemoteImageUrl } from '@/services/images/imageCache';

export interface CachedImageState {
  /** URI pronta para o `<Image>`: local quando em cache, remota caso contrário. */
  uri: string | null;
  /** `true` enquanto o download/resolução está em andamento. */
  loading: boolean;
  /** `true` quando o download falhou (ex.: offline sem cache prévio). */
  error: boolean;
}

interface ResolvedImage {
  source: string;
  uri: string | null;
  error: boolean;
}

/**
 * Resolve uma URI de imagem remota através do cache em disco.
 *
 * Imagens não remotas (`file://`, `data:` etc.) passam direto. O estado é
 * descartado quando o componente desmonta, evitando atualizações em componentes
 * desmontados (`isMounted` via flag `active`).
 */
export function useCachedImage(remoteUri: string | null | undefined): CachedImageState {
  const [resolved, setResolved] = useState<ResolvedImage | null>(null);

  useEffect(() => {
    if (!remoteUri || !isRemoteImageUrl(remoteUri)) return;

    let active = true;
    getCachedImageUri(remoteUri).then(
      (localUri) => {
        if (!active) return;
        setResolved({ source: remoteUri, uri: localUri, error: false });
      },
      () => {
        if (!active) return;
        setResolved({ source: remoteUri, uri: null, error: true });
      }
    );

    return () => {
      active = false;
    };
  }, [remoteUri]);

  if (!remoteUri) {
    return { uri: null, loading: false, error: false };
  }
  if (!isRemoteImageUrl(remoteUri)) {
    return { uri: remoteUri, loading: false, error: false };
  }
  if (resolved?.source === remoteUri) {
    return { uri: resolved.uri, loading: false, error: resolved.error };
  }
  return { uri: null, loading: true, error: false };
}
