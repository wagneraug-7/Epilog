import React, { useState } from 'react';
import { View } from 'react-native';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { getLibraryCounts } from '@/database/repositories/mediaRepository';
import {
  exportBackup,
  importBackup,
  serializeBackup,
} from '@/services/backup/backupService';
import {
  pickBackupFile,
  shareBackupFile,
  writeBackupFile,
} from '@/services/backup/files';
import { BackupValidationError } from '@/services/backup/types';
import type { BackupFile } from '@/services/backup/types';
import { validateBackup } from '@/services/backup/validation';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  CountPill,
  InlineMessageView,
  SettingsCard,
  settingsStyles,
  type InlineMessage,
} from '@/components/settings/SettingsCard';

const APP_VERSION = '1.1.0';

function backupCount(items: BackupFile['items']): { titles: number; episodes: number } {
  return {
    titles: items.length,
    episodes: items.reduce(
      (total, item) =>
        total + item.seasons.reduce((sum, season) => sum + season.episodes.length, 0),
      0
    ),
  };
}

/** Seção de backup: exportação e importação/restauração do JSON v3. */
export function BackupSettingsSection({ version = APP_VERSION }: { version?: string }) {
  const db = useDatabaseExecutor();
  const theme = useTheme();

  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null);
  const [backupMessage, setBackupMessage] = useState<InlineMessage | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupFile | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [importing, setImporting] = useState(false);

  const counts = useAsyncData(() => getLibraryCounts(db), [db]);

  const runExport = async () => {
    setBackupBusy('export');
    setBackupMessage(null);
    try {
      const backup = await exportBackup(db, version);
      if (backup.items.length === 0) {
        setBackupMessage({
          tone: 'info',
          text: 'Sua biblioteca está vazia. Adicione títulos antes de exportar.',
        });
        return;
      }
      const file = await writeBackupFile(serializeBackup(backup));
      const totals = backupCount(backup.items);
      await shareBackupFile(file);
      setBackupMessage({
        tone: 'success',
        text: `Backup com ${totals.titles} ${
          totals.titles === 1 ? 'título' : 'títulos'
        } e ${totals.episodes} ${
          totals.episodes === 1 ? 'episódio' : 'episódios'
        } pronto para compartilhar.`,
      });
    } catch (error) {
      setBackupMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setBackupBusy(null);
    }
  };

  const chooseImport = async () => {
    setBackupBusy('import');
    setBackupMessage(null);
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(picked.contents);
      } catch {
        throw new BackupValidationError('O arquivo selecionado não é um JSON válido.');
      }
      const backup = validateBackup(parsed);
      const totals = backupCount(backup.items);
      if (totals.titles === 0) {
        setBackupMessage({ tone: 'info', text: 'O backup selecionado não contém títulos.' });
        return;
      }
      setPendingBackup(backup);
      setPendingName(picked.fileName);
    } catch (error) {
      setBackupMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setBackupBusy(null);
    }
  };

  const confirmImport = async () => {
    if (!pendingBackup) return;
    setImporting(true);
    setBackupMessage(null);
    try {
      const summary = await importBackup(db, pendingBackup);
      bumpLibraryVersion();
      const parts = [
        summary.importedItems > 0
          ? `${summary.importedItems} ${summary.importedItems === 1 ? 'título importado' : 'títulos importados'}`
          : null,
        summary.mergedItems > 0
          ? `${summary.mergedItems} ${summary.mergedItems === 1 ? 'título mesclado' : 'títulos mesclados'}`
          : null,
        summary.restoredEpisodes > 0
          ? `${summary.restoredEpisodes} ${summary.restoredEpisodes === 1 ? 'episódio restaurado' : 'episódios restaurados'}`
          : null,
      ].filter(Boolean);
      setBackupMessage({
        tone: 'success',
        text: `${parts.length > 0 ? parts.join(' · ') : 'Nada novo para importar.'}${
          summary.warnings.length > 0 ? ` Avisos: ${summary.warnings.join(' ')}` : ''
        }`,
      });
      setPendingBackup(null);
      setPendingName('');
    } catch (error) {
      setBackupMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setImporting(false);
    }
  };

  const pendingTotals = pendingBackup ? backupCount(pendingBackup.items) : null;

  return (
    <>
      <SettingsCard
        title="Backup"
        description="Exporte um arquivo JSON com toda a sua biblioteca ou restaure um backup. A importação nunca desmarca episódios que você já assistiu."
      >
        <View style={settingsStyles.countsRow}>
          <CountPill label="Títulos" value={counts.data?.total ?? 0} />
          <CountPill label="Filmes" value={counts.data?.movies ?? 0} />
          <CountPill label="Séries" value={counts.data?.series ?? 0} />
          <CountPill label="Assistindo" value={counts.data?.byStatus.WATCHING ?? 0} />
        </View>

        <View style={settingsStyles.actions}>
          <Button
            label="Exportar backup"
            icon="share-outline"
            size="sm"
            onPress={runExport}
            loading={backupBusy === 'export'}
            disabled={backupBusy !== null && backupBusy !== 'export'}
          />
          <Button
            label="Importar backup"
            icon="download-outline"
            variant="secondary"
            size="sm"
            onPress={chooseImport}
            loading={backupBusy === 'import'}
            disabled={backupBusy !== null && backupBusy !== 'import'}
          />
        </View>
        <InlineMessageView message={backupMessage} />
        <AppText variant="caption" color={theme.colors.textMuted}>
          Formato do arquivo: epilog-backup v3. Datas e histórico de episódios são preservados.
        </AppText>
      </SettingsCard>

      <ConfirmDialog
        visible={pendingBackup !== null}
        title="Importar backup?"
        message={
          pendingTotals
            ? `O arquivo “${pendingName}” contém ${pendingTotals.titles} ${
                pendingTotals.titles === 1 ? 'título' : 'títulos'
              } e ${pendingTotals.episodes} ${
                pendingTotals.episodes === 1 ? 'episódio' : 'episódios'
              }. Títulos já existentes serão mesclados sem desmarcar episódios assistidos.`
            : ''
        }
        confirmLabel="Importar"
        loading={importing}
        onConfirm={confirmImport}
        onCancel={() => {
          if (importing) return;
          setPendingBackup(null);
          setPendingName('');
        }}
      />
    </>
  );
}
