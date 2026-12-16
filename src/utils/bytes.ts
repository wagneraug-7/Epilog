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
