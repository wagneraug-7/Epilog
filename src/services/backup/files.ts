import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import {
  BackupFileTooLargeError,
  BackupReadError,
  MAX_BACKUP_FILE_BYTES,
  readBackupText,
} from './fileContents';

export { MAX_BACKUP_FILE_BYTES };

export interface PickedBackupFile {
  fileName: string;
  contents: string;
}

function fileStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function backupErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível acessar o arquivo de backup.';
}

/**
 * Grava o backup no diretório de cache do aplicativo e devolve o arquivo criado.
 * O arquivo é temporário; o compartilhamento com o usuário é que o preserva.
 */
export async function writeBackupFile(
  contents: string,
  date: Date = new Date()
): Promise<File> {
  try {
    const directory = new Directory(Paths.cache, 'backups');
    if (!directory.exists) {
      directory.create({ intermediates: true, idempotent: true });
    }
    const file = new File(directory, `epilog-backup-${fileStamp(date)}.json`);
    file.create({ overwrite: true, intermediates: true });
    await file.write(contents);
    return file;
  } catch (error) {
    throw new Error(`Não foi possível criar o arquivo de backup. ${backupErrorMessage(error)}`);
  }
}

export async function shareBackupFile(file: File): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error(
      `O compartilhamento não está disponível neste dispositivo. O backup foi salvo em ${file.uri}.`
    );
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Exportar backup do Epilog',
    UTI: 'public.json',
  });
}

/** Lê a URI com o `File` do expo-file-system (cópia em cache). */
async function readFromFile(uri: string): Promise<string> {
  return new File(uri).text();
}

/**
 * Lê a URI com `fetch`, usado como plano B quando o SAF nega acesso direto
 * (`content://`) ou quando o `File` não consegue abrir o arquivo.
 */
async function readFromFetch(uri: string): Promise<string> {
  const response = await fetch(uri);
  const contents = await response.text();
  if (!contents) throw new Error('Arquivo vazio.');
  return contents;
}

/**
 * Abre o seletor de arquivos e lê o conteúdo do backup escolhido.
 * Retorna `null` quando o usuário cancela a seleção.
 */
export async function pickBackupFile(): Promise<PickedBackupFile | null> {
  let result: DocumentPicker.DocumentPickerResult;
  try {
    result = await DocumentPicker.getDocumentAsync({
      // `*/*` evita que o Android esconda o backup por causa do MIME informado
      // pelo provedor (às vezes `application/octet-stream` ou vazio).
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
  } catch (error) {
    throw new Error(`Não foi possível abrir o seletor de arquivos. ${backupErrorMessage(error)}`);
  }

  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) {
    throw new Error('Nenhum arquivo foi selecionado.');
  }
  if (asset.size !== undefined && asset.size > MAX_BACKUP_FILE_BYTES) {
    throw new BackupFileTooLargeError();
  }

  try {
    const { contents } = await readBackupText(
      { uri: asset.uri },
      { readFile: readFromFile, readFetch: readFromFetch }
    );
    return { fileName: asset.name, contents };
  } catch (error) {
    if (error instanceof BackupReadError) throw error;
    throw new Error(`Não foi possível ler o arquivo selecionado. ${backupErrorMessage(error)}`);
  }
}
