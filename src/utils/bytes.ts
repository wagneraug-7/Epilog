/**
 * Formata bytes em B, KB ou MB com vírgula decimal (pt-BR).
 *
 * Valores inválidos/negativos viram `0 B`. Sem casas decimais supérfluas:
 * `1024` → `1 KB`, `1536` → `1,5 KB`, `1048576` → `1 MB`.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${formatNumber(kilobytes)} KB`;

  return `${formatNumber(kilobytes / 1024)} MB`;
}

function formatNumber(value: number): string {
  const formatted = value >= 10 ? value.toFixed(0) : value.toFixed(1);
  return formatted.replace('.', ',').replace(/,0$/, '');
}
