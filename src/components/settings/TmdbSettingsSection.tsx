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
import { envTmdbApiKey, useTmdbClient } from '@/services/tmdb/useTmdbClient';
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

/** Seção do TMDB: chave da API, teste de conexão, salvamento e remoção. */
export function TmdbSettingsSection() {
  const db = useDatabaseExecutor();
  const theme = useTheme();
  const client = useTmdbClient();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState<'save' | 'test' | 'remove' | null>(null);
  const [keyMessage, setKeyMessage] = useState<InlineMessage | null>(null);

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

  return (
    <SettingsCard
      title="TMDB"
      description="A chave permite pesquisar e importar capas, sinopses, temporadas e episódios. Cadastros manuais continuam funcionando sem ela."
    >
      {storedKey ? (
        <View style={[settingsStyles.keyStatus, { borderColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textSecondary}>
            Chave salva neste dispositivo: {storedKey.slice(0, 4)}••••{storedKey.slice(-4)}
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
  );
}
