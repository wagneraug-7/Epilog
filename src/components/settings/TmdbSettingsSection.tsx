import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import {
  deleteSetting,
  getSetting,
  setSetting,
  SETTINGS_KEYS,
} from '@/database/repositories/settingsRepository';
import { describeTmdbError } from '@/services/tmdb/client';
import type { TmdbConnectionMode } from '@/services/tmdb/client';
import {
  envTmdbApiKey,
  envTmdbProxyUrl,
  useTmdbClient,
} from '@/services/tmdb/useTmdbClient';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  InlineMessageView,
  SettingsCard,
  settingsStyles,
  type InlineMessage,
} from '@/components/settings/SettingsCard';

function fallbackMode(): TmdbConnectionMode {
  if (envTmdbApiKey) return 'direct';
  if (envTmdbProxyUrl) return 'proxy';
  return 'none';
}

export function TmdbSettingsSection() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const client = useTmdbClient();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const [mode, setMode] = useState<TmdbConnectionMode | null>(null);
  const [keyBusy, setKeyBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [keyMessage, setKeyMessage] = useState<InlineMessage | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getSetting(db, SETTINGS_KEYS.tmdbApiKey), client.connectionMode()])
      .then(([value, currentMode]) => {
        if (!active) return;
        setStoredKey(value);
        setMode(currentMode);
      })
      .catch(() => {
        if (active) setMode(fallbackMode());
      });
    return () => {
      active = false;
    };
  }, [client, db]);

  const saveApiKey = async () => {
    const value = apiKeyInput.trim();
    setKeyBusy('save');
    setKeyMessage(null);
    try {
      if (!value) {
        await deleteSetting(db, SETTINGS_KEYS.tmdbApiKey);
        setStoredKey(null);
        setMode(fallbackMode());
        setKeyMessage({ tone: 'info', text: 'Chave própria removida. O proxy padrão volta a ser usado.' });
        return;
      }
      await setSetting(db, SETTINGS_KEYS.tmdbApiKey, value);
      setStoredKey(value);
      setMode('direct');
      setApiKeyInput('');
      setKeyMessage({ tone: 'success', text: 'Chave própria do TMDB salva neste dispositivo.' });
    } catch (error) {
      setKeyMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setKeyBusy(null);
    }
  };

  const testConnection = async () => {
    setKeyBusy('test');
    setKeyMessage(null);
    try {
      await client.testConnection();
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
      setMode(fallbackMode());
      setKeyMessage({ tone: 'info', text: 'Chave própria removida. O proxy padrão volta a ser usado.' });
    } catch (error) {
      setKeyMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setKeyBusy(null);
    }
  };

  return (
    <SettingsCard
      title="Configuração Avançada · Chave própria do TMDB (opcional)"
      description="O aplicativo já vem conectado ao TMDB e funciona pronto para uso, sem chave. Abra esta seção apenas se quiser usar sua própria chave."
      collapsible
      defaultExpanded={false}
    >
      {storedKey ? (
        <View style={[settingsStyles.keyStatus, { borderColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textSecondary}>
            Chave própria salva neste dispositivo: {storedKey.slice(0, 4)}••••{storedKey.slice(-4)}
          </AppText>
        </View>
      ) : mode === null ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Verificando a conexão com o TMDB…
        </AppText>
      ) : mode === 'proxy' ? (
        <View style={[settingsStyles.keyStatus, { borderColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textSecondary}>
            Conexão padrão ativa pelo proxy do Epilog. Nenhuma chave é necessária.
          </AppText>
        </View>
      ) : envTmdbApiKey ? (
        <View style={[settingsStyles.keyStatus, { borderColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textSecondary}>
            Chave configurada via EXPO_PUBLIC_TMDB_API_KEY. A chave salva abaixo tem prioridade.
          </AppText>
        </View>
      ) : (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Nenhum proxy ou chave configurados neste build. O catálogo manual continua funcionando.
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
        helper="A chave fica salva somente neste aparelho e tem prioridade sobre o proxy."
      />

      <View style={settingsStyles.actions}>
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
          onPress={testConnection}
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
  );
}
