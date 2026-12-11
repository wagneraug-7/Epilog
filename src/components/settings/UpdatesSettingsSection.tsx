import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import { useTheme } from '@/theme/ThemeProvider';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import {
  isRemoteVersionNewer,
  parseRemoteVersionManifest,
  type RemoteVersionManifest,
} from '@/services/updates/version';
import {
  InlineMessageView,
  SettingsCard,
  settingsStyles,
  type InlineMessage,
} from './SettingsCard';

function resolveVersionCheckUrl(): string | null {
  const extraValue = Constants.expoConfig?.extra?.versionCheckUrl;
  const candidates = [
    typeof extraValue === 'string' ? extraValue : '',
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_VERSION_CHECK_URL ?? '' : '',
  ];

  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
  }
  return null;
}

const VERSION_CHECK_URL = resolveVersionCheckUrl();

function updateStatusLabel(): string {
  if (!Updates.isEnabled) return 'OTA indisponível neste ambiente';
  if (Updates.isEmbeddedLaunch) return 'Versão embutida no app';
  if (Updates.updateId) return `OTA ${Updates.updateId.slice(0, 8)}`;
  return 'Versão embutida no app';
}

/**
 * Seção de atualizações: versão instalada, canal OTA e verificação manual.
 *
 * A checagem combina `expo-updates` (bundle JavaScript) com um `version.json`
 * remoto opcional, que avisa quando existe um novo APK nativo para instalar.
 */
export function UpdatesSettingsSection({ version }: { version: string }) {
  const theme = useTheme();
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [apkManifest, setApkManifest] = useState<RemoteVersionManifest | null>(null);
  const [message, setMessage] = useState<InlineMessage | null>(null);

  const checkForUpdates = async () => {
    setChecking(true);
    setMessage(null);
    setDownloaded(false);
    setApkManifest(null);

    let otaMessage: InlineMessage | null = null;
    let updateReady = false;

    if (!Updates.isEnabled) {
      otaMessage = {
        tone: 'info',
        text: 'Atualizações OTA ficam disponíveis apenas em builds preview ou produção, não no Expo Go ou em desenvolvimento. A checagem de APK continua disponível quando configurada.',
      };
    } else {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          updateReady = true;
          otaMessage = {
            tone: 'success',
            text: fetched.isNew
              ? 'Nova atualização OTA baixada. Toque em “Aplicar atualização” para reiniciar o app com ela.'
              : 'A atualização OTA já estava baixada. Toque em “Aplicar atualização” para usá-la.',
          };
        } else {
          otaMessage = {
            tone: 'success',
            text: 'Você já está na versão OTA mais recente.',
          };
        }
      } catch (cause) {
        otaMessage = { tone: 'error', text: toErrorMessage(cause) };
      }
    }

    let apk: RemoteVersionManifest | null = null;
    let apkMessage: InlineMessage | null = null;

    if (VERSION_CHECK_URL) {
      try {
        const url = new URL(VERSION_CHECK_URL);
        url.searchParams.set('t', String(Date.now()));
        const response = await fetch(url.toString(), { cache: 'no-store' });
        if (response.ok) {
          const manifest = parseRemoteVersionManifest(await response.json());
          if (manifest && isRemoteVersionNewer(manifest.version, version)) {
            apk = manifest;
            apkMessage = {
              tone: 'info',
              text: `Existe um APK nativo mais novo (${manifest.version}) disponível para instalar.`,
            };
          }
        }
      } catch {
        // version.json é opcional: falhas de rede não devem gerar erro na tela.
      }
    }

    setDownloaded(updateReady);
    setApkManifest(apk);
    setMessage(apkMessage ?? otaMessage);
    setChecking(false);
  };

  const applyUpdate = async () => {
    setApplying(true);
    setMessage(null);
    try {
      await Updates.reloadAsync();
    } catch (cause) {
      setMessage({ tone: 'error', text: toErrorMessage(cause) });
      setApplying(false);
    }
  };

  const openApk = async () => {
    if (!apkManifest?.apkUrl) return;
    try {
      await Linking.openURL(apkManifest.apkUrl);
    } catch (cause) {
      setMessage({ tone: 'error', text: toErrorMessage(cause) });
    }
  };

  return (
    <SettingsCard
      title="Atualizações"
      description="Confira a versão instalada, o canal OTA e a disponibilidade de novas builds."
    >
      <View style={settingsStyles.statRow}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Versão do aplicativo
        </AppText>
        <AppText variant="bodyStrong">{version}</AppText>
      </View>
      <View style={settingsStyles.statRow}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Canal OTA
        </AppText>
        <AppText variant="bodyStrong">{Updates.channel ?? '—'}</AppText>
      </View>
      <View style={settingsStyles.statRow}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Atualização em execução
        </AppText>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {updateStatusLabel()}
        </AppText>
      </View>
      {Updates.isEnabled && Updates.createdAt ? (
        <View style={settingsStyles.statRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Publicada em
          </AppText>
          <AppText variant="bodyStrong">
            {Updates.createdAt.toLocaleString('pt-BR')}
          </AppText>
        </View>
      ) : null}
      {apkManifest?.notes ? (
        <AppText variant="caption" color={theme.colors.textSecondary}>
          {apkManifest.notes}
        </AppText>
      ) : null}

      <View style={settingsStyles.actions}>
        <Button
          label="Verificar atualizações"
          icon="cloud-download-outline"
          variant="secondary"
          size="sm"
          onPress={checkForUpdates}
          loading={checking}
          disabled={applying}
        />
        {downloaded ? (
          <Button
            label="Aplicar atualização"
            icon="reload-outline"
            size="sm"
            onPress={applyUpdate}
            loading={applying}
          />
        ) : null}
        {apkManifest?.apkUrl ? (
          <Button
            label={`Baixar APK ${apkManifest.version}`}
            icon="download-outline"
            size="sm"
            onPress={openApk}
          />
        ) : null}
      </View>

      <InlineMessageView message={message} />

      <AppText variant="caption" color={theme.colors.textMuted}>
        O canal <AppText variant="caption">preview</AppText> baixa atualizações OTA automaticamente
        ao abrir o app. Um APK nativo novo só é necessário quando a versão do runtime muda; nesse
        caso, o Epilog consulta o <AppText variant="caption">version.json</AppText> remoto
        configurado.
      </AppText>
    </SettingsCard>
  );
}
