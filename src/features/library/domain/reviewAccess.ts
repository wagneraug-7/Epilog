import type { LibraryStatus } from '@/types/models';

export const REVIEW_LOCKED_MESSAGE =
  'Marque este título como assistido para liberar nota e resenha.';

export const REVIEW_LOCKED_HINT =
  'Títulos em “Quero assistir” não podem ser avaliados. Mude o status para Assistindo, Concluído, Pausado, Abandonado ou Reassistindo.';

export function canReviewMedia(status: LibraryStatus): boolean {
  return status !== 'PLANNED';
}

export function reviewLockMessage(status: LibraryStatus): string | null {
  return canReviewMedia(status) ? null : REVIEW_LOCKED_MESSAGE;
}
