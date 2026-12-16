export interface RemoteVersionManifest {
  version: string;
  apkUrl: string | null;
  notes: string | null;
}

const VERSION_PATTERN = /^\d+(\.\d+)*$/;
const HTTP_URL_PATTERN = /^https?:\/\//i;

function versionSegments(version: string): number[] {
  const trimmed = version.trim().replace(/^v/i, '');
  if (!VERSION_PATTERN.test(trimmed)) return [0];
  return trimmed.split('.').map((part) => Number(part));
}

export function compareVersions(a: string, b: string): number {
  const left = versionSegments(a);
  const right = versionSegments(b);
  const length = Math.max(left.length, right.length);

  for (let index = 0; index < length; index += 1) {
    const leftPart = left[index] ?? 0;
    const rightPart = right[index] ?? 0;
    if (leftPart !== rightPart) return leftPart - rightPart;
  }

  return 0;
}

export function isRemoteVersionNewer(remote: string, current: string): boolean {
  return compareVersions(remote, current) > 0;
}

export function parseRemoteVersionManifest(value: unknown): RemoteVersionManifest | null {
  if (typeof value !== 'object' || value === null) return null;

  const record = value as Record<string, unknown>;
  const version = typeof record.version === 'string' ? record.version.trim() : '';
  if (!VERSION_PATTERN.test(version)) return null;

  const apkCandidate = typeof record.apkUrl === 'string' ? record.apkUrl.trim() : '';
  const apkUrl = HTTP_URL_PATTERN.test(apkCandidate) ? apkCandidate : null;
  const notes = typeof record.notes === 'string' && record.notes.trim() ? record.notes.trim() : null;

  return { version, apkUrl, notes };
}
