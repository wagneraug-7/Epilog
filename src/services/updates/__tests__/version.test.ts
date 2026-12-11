import {
  compareVersions,
  isRemoteVersionNewer,
  parseRemoteVersionManifest,
} from '@/services/updates/version';

describe('comparação de versões do app', () => {
  it('compara versões numéricas com componentes ausentes', () => {
    expect(compareVersions('1.3.0', '1.3.0')).toBe(0);
    expect(compareVersions('1.3', '1.3.0')).toBe(0);
    expect(compareVersions('1.3.1', '1.3.0')).toBeGreaterThan(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.9', '1.3.0')).toBeLessThan(0);
    expect(compareVersions('v1.4.0', '1.3.0')).toBeGreaterThan(0);
  });

  it('só considera atualização quando a versão remota é maior', () => {
    expect(isRemoteVersionNewer('1.3.1', '1.3.0')).toBe(true);
    expect(isRemoteVersionNewer('1.3.0', '1.3.0')).toBe(false);
    expect(isRemoteVersionNewer('1.2.0', '1.3.0')).toBe(false);
  });

  it('valida o manifesto remoto version.json', () => {
    expect(
      parseRemoteVersionManifest({
        version: '1.3.1',
        apkUrl: 'https://exemplo.com/epilog-1.3.1.apk',
        notes: ' Correções de compartilhamento ',
      })
    ).toEqual({
      version: '1.3.1',
      apkUrl: 'https://exemplo.com/epilog-1.3.1.apk',
      notes: 'Correções de compartilhamento',
    });

    expect(parseRemoteVersionManifest({ version: '1.3.1' })).toEqual({
      version: '1.3.1',
      apkUrl: null,
      notes: null,
    });

    expect(
      parseRemoteVersionManifest({
        version: '1.3.1',
        apkUrl: 'ftp://inseguro/epilog.apk',
      })
    ).toEqual({ version: '1.3.1', apkUrl: null, notes: null });

    expect(parseRemoteVersionManifest({ version: 'versão' })).toBeNull();
    expect(parseRemoteVersionManifest({ apkUrl: 'https://exemplo.com/a.apk' })).toBeNull();
    expect(parseRemoteVersionManifest(null)).toBeNull();
    expect(parseRemoteVersionManifest('1.3.1')).toBeNull();
  });
});
