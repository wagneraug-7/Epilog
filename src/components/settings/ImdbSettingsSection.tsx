import React, { useState } from 'react';
import { View } from 'react-native';

import { useDatabaseExecutor } from '@/database/DatabaseProvider';
import { listMediaMissingImdbRating } from '@/database/repositories/mediaRepository';
import { getSetting, SETTINGS_KEYS } from '@/database/repositories/settingsRepository';
import { refreshMediaImdb } from '@/services/imdb/refresh';
import { envTmdbApiKey, useTmdbClient } from '@/services/tmdb/useTmdbClient';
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

/**
 * Sincronização em lote das notas do IMDb faltantes.
 *
 * Usa exatamente a mesma função do preenchimento automático das telas de
 * detalhe (`refreshMediaImdb`), garantindo que filmes e séries sigam o mesmo
 * fluxo: TMDB → `external_ids` → nota IMDb (Cinemeta → JSON-LD → imdbapi.dev)
 * → SQLite (com backfill dos episódios nas séries).
 */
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

    // Lê a chave na hora do toque para refletir uma configuração recém-salva.
    let hasTmdbKey = Boolean(envTmdbApiKey);
    if (!hasTmdbKey) {
      try {
        hasTmdbKey = Boolean((await getSetting(db, SETTINGS_KEYS.tmdbApiKey))?.trim());
      } catch {
        hasTmdbKey = false;
      }
    }

    // Títulos com `imdb_id` salvo não dependem do TMDB; os demais, sim.
    const queue = hasTmdbKey ? missing : missing.filter((item) => item.imdbId !== null);
    const waitingForKey = missing.length - queue.length;

    if (queue.length === 0) {
      setMessage({
        tone: 'error',
        text: 'Configure uma chave do TMDB para descobrir o identificador IMDb destes títulos. Títulos com IMDb salvo podem ser sincronizados sem chave.',
      });
      return;
    }

    setBusy(true);
    let updated = 0;
    let withoutRating = 0;

    try {
      for (let index = 0; index < queue.length; index += 1) {
        setProgress({ done: index, total: queue.length });
        const candidate = queue[index];
        if (!candidate) continue;
        try {
          const result = await refreshMediaImdb({ db, client, item: candidate });
          if (result.imdbRating !== null) updated += 1;
          else withoutRating += 1;
        } catch {
          // Falha de rede/TMDB em um título não interrompe os demais.
          withoutRating += 1;
        }
      }

      setProgress({ done: queue.length, total: queue.length });
      bumpLibraryVersion();

      if (updated > 0) {
        const skipped =
          withoutRating > 0
            ? ` ${withoutRating} ${
                withoutRating === 1 ? 'título ficou' : 'títulos ficaram'
              } sem nota na fonte ou sem conexão.`
            : '';
        const needingKey =
          waitingForKey > 0
            ? ` ${waitingForKey} ${
                waitingForKey === 1 ? 'título precisa' : 'títulos precisam'
              } de uma chave do TMDB para descobrir o IMDb.`
            : '';
        setMessage({
          tone: 'success',
          text: `Notas do IMDb atualizadas em ${updated} ${
            updated === 1 ? 'título' : 'títulos'
          }.${skipped}${needingKey}`,
        });
      } else {
        const needingKey =
          waitingForKey > 0
            ? ` ${waitingForKey} ${
                waitingForKey === 1 ? 'título precisa' : 'títulos precisam'
              } de uma chave do TMDB.`
            : '';
        setMessage({
          tone: 'info',
          text: `Nenhuma nota nova foi encontrada. Os títulos podem estar sem nota na fonte ou sem conexão com a internet.${needingKey}`,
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
