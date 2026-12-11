/**
 * Paleta fixa dos cards compartilháveis.
 *
 * Os cards usam sempre a identidade escura do Epilog (Obsidiana + Violeta),
 * independentemente do tema claro/escuro escolhido no aplicativo, para que a
 * imagem exportada tenha uma assinatura visual consistente.
 */
export const SHARE_COLORS = {
  background: '#0B0D10',
  card: '#14171D',
  cardElevated: '#1C2029',
  border: '#232834',
  borderStrong: '#323949',
  text: '#F4F6FA',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  accent: '#8B5CF6',
  accentSoft: 'rgba(139, 92, 246, 0.16)',
  star: '#A78BFA',
} as const;
