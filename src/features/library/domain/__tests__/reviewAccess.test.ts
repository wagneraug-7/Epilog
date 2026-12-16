import {
  REVIEW_LOCKED_HINT,
  REVIEW_LOCKED_MESSAGE,
  canReviewMedia,
  reviewLockMessage,
} from '@/features/library/domain/reviewAccess';

describe('trava de avaliação', () => {
  it('bloqueia apenas títulos em “Quero assistir”', () => {
    expect(canReviewMedia('PLANNED')).toBe(false);
    expect(canReviewMedia('WATCHING')).toBe(true);
    expect(canReviewMedia('COMPLETED')).toBe(true);
    expect(canReviewMedia('PAUSED')).toBe(true);
    expect(canReviewMedia('DROPPED')).toBe(true);
    expect(canReviewMedia('REWATCHING')).toBe(true);
  });

  it('devolve a mensagem de bloqueio apenas quando necessário', () => {
    expect(reviewLockMessage('PLANNED')).toBe(REVIEW_LOCKED_MESSAGE);
    expect(reviewLockMessage('WATCHING')).toBeNull();
    expect(reviewLockMessage('REWATCHING')).toBeNull();
  });

  it('explica como liberar a avaliação', () => {
    expect(REVIEW_LOCKED_HINT).toContain('Assistindo');
    expect(REVIEW_LOCKED_HINT).toContain('Reassistindo');
  });
});
