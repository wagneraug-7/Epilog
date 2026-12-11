export interface RemoteVersionManifest {
  version: string;
  /** URL direta do APK, quando o app for distribuído fora das lojas. */
  apkUrl: string | null;
  /** Notas de versão opcionais exibidas na tela de atualizações. */
  notes: string | null;
}

const VERSION_PATTERN = /^\d+(\.\d+)*$/;
const HTTP_URL_PATTERN = /^https?:\/\//i;

function versionSegments(version: string): number[] {
  const trimmed = version.trim().replace(/^v/i, '');
  if (!VERSION_PATTERN.test(trimmed)) return [0];
  return trimmed.split('.').map((part) => Number(part));
}

/**
 * Compara duas versões numéricas (`1.3.0`, `1.10.2`).
 *
 * Retorna negativo quando `a < b`, zero quando iguais e positivo quando
 * `a > b`. Componentes ausentes contam como zero, então `1.3` equivale a
 * `1.3.0`.
 */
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

/** `true` quando o manifesto remoto anuncia uma versão mais nova. */
export function isRemoteVersionNewer(remote: string, current: string): boolean {
  return compareVersions(remote, current) > 0;
}

/**
 * Valida o JSON opcional de `version.json`.
 *
 * Formato esperado:
 * ```json
 * { "version": "1.3.1", "apkUrl": "https://.../epilog-1.3.1.apk", "notes": "..." }
 * ```
 * Entradas sem versão válida são descartadas para nunca exibir um aviso falso.
 */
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
