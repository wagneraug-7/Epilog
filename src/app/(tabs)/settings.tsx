import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { getLibraryCounts } from '@/database/repositories/mediaRepository';
import {
  deleteSetting,
  getSetting,
  setSetting,
  SETTINGS_KEYS,
} from '@/database/repositories/settingsRepository';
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
import {
  BackupValidationError,
} from '@/services/backup/types';
import type { BackupFile } from '@/services/backup/types';
import { validateBackup } from '@/services/backup/validation';
import { describeTmdbError } from '@/services/tmdb/client';
import { envTmdbApiKey, useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { useAsyncData, toErrorMessage } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme, useThemeController } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/tokens';
import { Screen } from '@/components/layout/Screen';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/AppText';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

const THEME_OPTIONS: { label: string; value: ThemeMode }[] = [
  { label: 'Escuro', value: 'dark' },
  { label: 'Claro', value: 'light' },
  { label: 'Sistema', value: 'system' },
];

type MessageTone = 'success' | 'error' | 'info';

interface InlineMessage {
  tone: MessageTone;
  text: string;
}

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

export default function SettingsScreen() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const client = useTmdbClient();
  const { mode, setMode } = useThemeController();

  const [themeMessage, setThemeMessage] = useState<InlineMessage | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [keyMessage, setKeyMessage] = useState<InlineMessage | null>(null);

  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(null);
  const [backupMessage, setBackupMessage] = useState<InlineMessage | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupFile | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [importing, setImporting] = useState(false);

  const counts = useAsyncData(() => getLibraryCounts(db), [db]);

  useEffect(() => {
    let active = true;
    getSetting(db, SETTINGS_KEYS.tmdbApiKey)
      .then((value) => {
        if (active) setStoredKey(value);
      })
      .catch(() => {
        // Sem chave salva o aplicativo continua funcionando no modo manual.
      });
    return () => {
      active = false;
    };
  }, [db]);

  const changeTheme = async (next: ThemeMode) => {
    setThemeMessage(null);
    try {
      await setMode(next);
    } catch (error) {
      setThemeMessage({ tone: 'error', text: toErrorMessage(error) });
    }
  };

  const saveApiKey = async () => {
    const value = apiKeyInput.trim();
    setKeyBusy('save');
    setKeyMessage(null);
    try {
      if (!value) {
        await deleteSetting(db, SETTINGS_KEYS.tmdbApiKey);
        setStoredKey(null);
        setKeyMessage({ tone: 'info', text: 'Chave salva removida.' });
        return;
      }
      await setSetting(db, SETTINGS_KEYS.tmdbApiKey, value);
      setStoredKey(value);
      setApiKeyInput('');
      setKeyMessage({ tone: 'success', text: 'Chave do TMDB salva neste dispositivo.' });
    } catch (error) {
      setKeyMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setKeyBusy(null);
    }
  };

  const testApiKey = async () => {
    setKeyBusy('test');
    setKeyMessage(null);
    try {
      await client.testApiKey();
      setKeyMessage({ tone: 'success', text: 'Conexão com o TMDB funcionando.' });
    } catch (error) {
      setKeyMessage({ tone: 'error', text: describeTmdbError(error) });
    } finally {
      setKeyBusy(null);
    }
  };

  const removeApiKey = async () => {
    if (!storedKey) return;
    setKeyBusy('remove');
    setKeyMessage(null);
    try {
      await deleteSetting(db, SETTINGS_KEYS.tmdbApiKey);
      setStoredKey(null);
      setKeyMessage({ tone: 'info', text: 'Chave do TMDB removida deste dispositivo.' });
    } catch (error) {
      setKeyMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setKeyBusy(null);
    }
  };

  const runExport = async () => {
    setBackupBusy('export');
    setBackupMessage(null);
    try {
      const backup = await exportBackup(db, APP_VERSION);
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
    <Screen>
      <ScreenHeader
        eyebrow="Preferências"
        title="Configurações"
        subtitle="Aparência, TMDB e seus backups"
      />

      <SettingsCard
        title="Aparência"
        description="O tema escuro é o padrão do Epilog. A opção Sistema acompanha o aparelho."
      >
        <SegmentedControl
          options={THEME_OPTIONS}
          value={mode}
          onChange={changeTheme}
          accessibilityLabel="Tema do aplicativo"
        />
        <InlineMessageView message={themeMessage} />
      </SettingsCard>

      <SettingsCard
        title="TMDB"
        description="A chave permite pesquisar e importar capas, sinopses, temporadas e episódios. Cadastros manuais continuam funcionando sem ela."
      >
        {storedKey ? (
          <View style={[styles.keyStatus, { borderColor: theme.colors.border }]}>
            <AppText variant="caption" color={theme.colors.textSecondary}>
              Chave salva neste dispositivo: {storedKey.slice(0, 4)}••••{storedKey.slice(-4)}
            </AppText>
          </View>
        ) : envTmdbApiKey ? (
          <View style={[styles.keyStatus, { borderColor: theme.colors.border }]}>
            <AppText variant="caption" color={theme.colors.textSecondary}>
              Chave configurada via EXPO_PUBLIC_TMDB_API_KEY. A chave salva abaixo tem prioridade.
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" color={theme.colors.textMuted}>
            Nenhuma chave configurada. Você ainda pode usar o catálogo manual.
          </AppText>
        )}

        <Input
          label="Chave da API"
          placeholder="Cole aqui sua chave do TMDB"
          value={apiKeyInput}
          onChangeText={setApiKeyInput}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          helper="A chave fica salva somente neste aparelho."
        />

        <View style={styles.actions}>
          <Button
            label="Salvar chave"
            icon="save-outline"
            size="sm"
            onPress={saveApiKey}
            loading={keyBusy === 'save'}
            disabled={keyBusy !== null && keyBusy !== 'save'}
          />
          <Button
            label="Testar conexão"
            icon="pulse-outline"
            variant="secondary"
            size="sm"
            onPress={testApiKey}
            loading={keyBusy === 'test'}
            disabled={keyBusy !== null && keyBusy !== 'test'}
          />
          {storedKey ? (
            <Button
              label="Remover"
              icon="trash-outline"
              variant="danger"
              size="sm"
              onPress={removeApiKey}
              loading={keyBusy === 'remove'}
              disabled={keyBusy !== null && keyBusy !== 'remove'}
            />
          ) : null}
        </View>
        <InlineMessageView message={keyMessage} />
      </SettingsCard>

      <SettingsCard
        title="Backup"
        description="Exporte um arquivo JSON com toda a sua biblioteca ou restaure um backup. A importação nunca desmarca episódios que você já assistiu."
      >
        <View style={styles.countsRow}>
          <CountPill label="Títulos" value={counts.data?.total ?? 0} />
          <CountPill label="Filmes" value={counts.data?.movies ?? 0} />
          <CountPill label="Séries" value={counts.data?.series ?? 0} />
          <CountPill label="Assistindo" value={counts.data?.byStatus.WATCHING ?? 0} />
        </View>

        <View style={styles.actions}>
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
          Formato do arquivo: epilog-backup v1. Datas e histórico de episódios são preservados.
        </AppText>
      </SettingsCard>

      <SettingsCard
        title="Sobre o Epilog"
        description="Um diário pessoal de filmes e séries, sem contas e sem sincronização em nuvem."
      >
        <View style={styles.aboutRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Versão do aplicativo
          </AppText>
          <AppText variant="bodyStrong">{APP_VERSION}</AppText>
        </View>
        <View style={styles.aboutRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Armazenamento
          </AppText>
          <AppText variant="bodyStrong">SQLite local</AppText>
        </View>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Seus dados ficam apenas neste dispositivo. Exporte backups regularmente antes de trocar
          de aparelho ou desinstalar o aplicativo.
        </AppText>
        <View style={[styles.credits, { borderTopColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Este produto usa a API do TMDB, mas não é endossado ou certificado pelo TMDB.
          </AppText>
          <AppText
            variant="caption"
            color={theme.colors.accent}
            accessibilityRole="link"
            onPress={() => {
              void Linking.openURL('https://www.themoviedb.org');
            }}
          >
            themoviedb.org
          </AppText>
        </View>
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
    </Screen>
  );
}

function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <AppText variant="subtitle">{title}</AppText>
        <AppText variant="caption" color={theme.colors.textMuted}>
          {description}
        </AppText>
      </View>
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

function InlineMessageView({ message }: { message: InlineMessage | null }) {
  const theme = useTheme();
  if (!message) return null;
  const toneColor =
    message.tone === 'success'
      ? theme.colors.success
      : message.tone === 'error'
        ? theme.colors.danger
        : theme.colors.textSecondary;
  const backgroundColor =
    message.tone === 'success'
      ? theme.colors.successSoft
      : message.tone === 'error'
        ? theme.colors.dangerSoft
        : theme.colors.surfaceMuted;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.inlineMessage, { backgroundColor, borderColor: backgroundColor }]}
    >
      <AppText variant="caption" color={toneColor}>
        {message.text}
      </AppText>
    </View>
  );
}

function CountPill({ label, value }: { label: string; value: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.countPill, { backgroundColor: theme.colors.surfaceMuted }]}>
      <AppText variant="bodyStrong" align="center">
        {value}
      </AppText>
      <AppText variant="caption" color={theme.colors.textMuted} align="center">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 14,
    marginBottom: 14,
  },
  cardHeader: {
    gap: 4,
  },
  cardBody: {
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  keyStatus: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineMessage: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  countsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  countPill: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 2,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  credits: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 4,
  },
});
