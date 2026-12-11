import {
  BackupFileTooLargeError,
  BackupReadError,
  readBackupText,
} from '@/services/backup/fileContents';

describe('readBackupText', () => {
  it('lê primeiro a cópia em cache com o File, sem usar fetch', async () => {
    const readFile = jest.fn(async () => '{"format":"epilog-backup"}');
    const readFetch = jest.fn(async () => 'fetch');

    await expect(
      readBackupText({ uri: 'file:///cache/backup.json' }, { readFile, readFetch })
    ).resolves.toEqual({
      contents: '{"format":"epilog-backup"}',
      uri: 'file:///cache/backup.json',
      via: 'file',
    });
    expect(readFetch).not.toHaveBeenCalled();
  });

  it('faz fallback para fetch quando o File falha por permissão/SAF', async () => {
    const readFile = jest.fn(async () => {
      throw new Error('Permission denied: content://com.android.providers/downloads');
    });
    const readFetch = jest.fn(async () => '{"version":3}');

    const result = await readBackupText(
      { uri: 'content://com.android.providers.downloads/document/42' },
      { readFile, readFetch }
    );

    expect(result).toEqual({
      contents: '{"version":3}',
      uri: 'content://com.android.providers.downloads/document/42',
      via: 'fetch',
    });
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(readFetch).toHaveBeenCalledTimes(1);
  });

  it('tenta a URI alternativa quando a preferida não pode ser lida', async () => {
    const readFile = jest.fn(async (uri: string) => {
      if (uri.startsWith('content://')) throw new Error('SAF bloqueou');
      return '{"ok":true}';
    });
    const readFetch = jest.fn(async (uri: string) => {
      if (uri.startsWith('content://')) throw new Error('fetch bloqueado');
      return '{"ok":true}';
    });

    const result = await readBackupText(
      { uri: 'content://original/document/1', fallbackUri: 'file:///cache/copia.json' },
      { readFile, readFetch }
    );

    expect(result.uri).toBe('file:///cache/copia.json');
    expect(result.via).toBe('file');
    expect(result.contents).toBe('{"ok":true}');
  });

  it('descarta conteúdo vazio e continua para o próximo leitor', async () => {
    const readFile = jest.fn(async () => '   ');
    const readFetch = jest.fn(async () => '{"ok":true}');

    await expect(
      readBackupText({ uri: 'file:///cache/vazio.json' }, { readFile, readFetch })
    ).resolves.toMatchObject({ via: 'fetch', contents: '{"ok":true}' });
  });

  it('rejeita arquivos acima do limite', async () => {
    const readFile = jest.fn(async () => 'x'.repeat(16));
    const readFetch = jest.fn(async () => 'x'.repeat(16));

    await expect(
      readBackupText({ uri: 'file:///cache/grande.json' }, { readFile, readFetch }, 10)
    ).rejects.toBeInstanceOf(BackupFileTooLargeError);
    expect(readFetch).not.toHaveBeenCalled();
  });

  it('lança erro amigável quando todas as tentativas falham', async () => {
    const readFile = jest.fn(async () => {
      throw new Error('EACCES');
    });
    const readFetch = jest.fn(async () => {
      throw new Error('content:// indisponível');
    });

    const promise = readBackupText(
      { uri: 'content://documentos/1' },
      { readFile, readFetch }
    );

    await expect(promise).rejects.toBeInstanceOf(BackupReadError);
    await expect(promise).rejects.toThrow(/permissão/i);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(readFetch).toHaveBeenCalledTimes(1);
  });

  it('não repete a mesma URI quando preferida e alternativa coincidem', async () => {
    const readFile = jest.fn(async () => {
      throw new Error('sem acesso');
    });
    const readFetch = jest.fn(async () => {
      throw new Error('sem acesso');
    });

    await expect(
      readBackupText(
        { uri: 'file:///cache/a.json', fallbackUri: 'file:///cache/a.json' },
        { readFile, readFetch }
      )
    ).rejects.toBeInstanceOf(BackupReadError);

    expect(readFile).toHaveBeenCalledTimes(1);
    expect(readFetch).toHaveBeenCalledTimes(1);
  });
});
