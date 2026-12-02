const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayIsoDate(): string {
  return toIsoDate(new Date());
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Converte uma data digitada (DD/MM/AAAA) em timestamp ISO ao meio-dia local. */
export function parseBrDateToIso(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}

export function isValidDateInput(value: string): boolean {
  return parseBrDateToIso(value) !== null;
}

/** Converte DD/MM/AAAA em uma data de calendário YYYY-MM-DD (formato do TMDB). */
export function parseBrDateToIsoDate(value: string): string | null {
  const iso = parseBrDateToIso(value);
  if (!iso) return null;
  return toIsoDate(new Date(iso));
}

/** Formata uma data armazenada para o campo de digitação DD/MM/AAAA. */
export function formatBrDateInput(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}


function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = value.length === 10 ? `${value}T12:00:00` : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function formatShortDate(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';
  return `${formatDate(value)} às ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function formatRelativeDate(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return '—';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000);
  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  if (diffDays > 1 && diffDays < 30) return `há ${diffDays} dias`;
  return formatDate(value);
}

export function formatYear(value: number | null | undefined): string {
  return value ? String(value) : '—';
}

export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '—';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

type ReleaseLike = { airDate?: string | null; releaseDate?: string | null };

export function isEpisodeAired(episode: ReleaseLike, today = todayIsoDate()): boolean {
  const date = episode.airDate ?? episode.releaseDate;
  if (!date) return true;
  return date.slice(0, 10) <= today;
}

export function plural(value: number, singular: string, pluralWord: string): string {
  return `${value} ${value === 1 ? singular : pluralWord}`;
}
