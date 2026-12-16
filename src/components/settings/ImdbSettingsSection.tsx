import React, { useState } from 'react';
import { View } from 'react-native';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaMissingImdbRating } from '@/database/repositories/mediaRepository';
import { refreshMediaImdb } from '@/services/imdb/refresh';
import { useTmdbClient } from '@/services/tmdb/useTmdbClient';
import { runImdbBatchSync } from '@/features/settings/imdbBatchSync';
import { toErrorMessage, useAsyncData } from '@/hooks/useAsyncData';
import { bumpLibraryVersion } from '@/state/libraryEvents';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import {
  InlineMessageView,
  SettingsCard,
  settingsStyles,
  type InlineMessage,
} from './SettingsCard';

export function ImdbSettingsSection() {
  const db = useDatabaseExecutor();
  const client = useTmdbClient();
  const theme = useTheme();

  const candidates = useAsyncData(() => listMediaMissingImdbRating(db), [db]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<InlineMessage | null>(null);

  const missing = candidates.data ?? [];
  const total = missing.length;

  const syncMissingRatings = async () => {
    if (total === 0) {
      setMessage({
        tone: 'info',
        text: 'Todas as notas do IMDb já estão preenchidas na biblioteca.',
      });
      return;
    }

    setMessage(null);
    setBusy(true);

    try {
      const result = await runImdbBatchSync({
        client,
        items: missing,
        refresh: (candidate) => refreshMediaImdb({ db, client, item: candidate }),
        onProgress: (done, totalCount) => setProgress({ done, total: totalCount }),
      });

      bumpLibraryVersion();

      if (result.updated > 0) {
        const skipped =
          result.withoutRating > 0
            ? ` ${result.withoutRating} ${
                result.withoutRating === 1 ? 'título ficou' : 'títulos ficaram'
              } sem nota na fonte ou sem conexão.`
            : '';
        const waiting =
          result.waitingForConnection > 0
            ? ` ${result.waitingForConnection} ${
                result.waitingForConnection === 1 ? 'título precisa' : 'títulos precisam'
              } de conexão com o TMDB para descobrir o IMDb.`
            : '';
        setMessage({
          tone: 'success',
          text: `Notas do IMDb atualizadas em ${result.updated} ${
            result.updated === 1 ? 'título' : 'títulos'
          }.${skipped}${waiting}`,
        });
      } else if (result.waitingForConnection > 0 && result.withoutRating === 0) {
        setMessage({
          tone: 'error',
          text: 'Ative a conexão com o TMDB para descobrir o identificador IMDb destes títulos. Títulos com IMDb salvo podem ser sincronizados sem conexão.',
        });
      } else {
        const waiting =
          result.waitingForConnection > 0
            ? ` ${result.waitingForConnection} ${
                result.waitingForConnection === 1 ? 'título precisa' : 'títulos precisam'
              } de conexão com o TMDB.`
            : '';
        setMessage({
          tone: 'info',
          text: `Nenhuma nota nova foi encontrada. Os títulos podem estar sem nota na fonte ou sem conexão com a internet.${waiting}`,
        });
      }
    } catch (error) {
      setMessage({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <SettingsCard
      title="Notas do IMDb"
      description="Completa a nota IMDb de filmes e séries que ainda estão sem ela. A sincronização consulta o TMDB para descobrir o identificador IMDb e busca a nota no Cinemeta, no JSON-LD do IMDb e no imdbapi.dev."
    >
      <View style={settingsStyles.statRow}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Títulos sem nota do IMDb
        </AppText>
        <AppText variant="bodyStrong">
          {candidates.loading && candidates.data === null ? '…' : total}
        </AppText>
      </View>

      <AppText variant="caption" color={theme.colors.textMuted}>
        Cadastros manuais sem identificador do TMDB não entram na lista. A sincronização roda no
        aparelho, um título por vez.
      </AppText>

      <View style={settingsStyles.actions}>
        <Button
          label="Sincronizar notas do IMDb"
          icon="star-outline"
          variant="secondary"
          size="sm"
          onPress={syncMissingRatings}
          loading={busy}
          disabled={busy || total === 0}
        />
      </View>

      {progress ? (
        <AppText variant="caption" color={theme.colors.textSecondary}>
          {progress.done} de {progress.total} títulos verificados…
        </AppText>
      ) : null}

      <InlineMessageView message={message} />
    </SettingsCard>
  );
}
