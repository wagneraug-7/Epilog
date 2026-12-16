import React from 'react';
import { Linking, View } from 'react-native';
import Constants from 'expo-constants';

import { useTheme } from '@/theme/ThemeProvider';
import { Screen } from '@/components/layout/Screen';
import { TabScreenHeader } from '@/components/layout/TabScreenHeader';
import { AppText } from '@/components/ui/AppText';
import { AppearanceSettingsSection } from '@/components/settings/AppearanceSettingsSection';
import { TmdbSettingsSection } from '@/components/settings/TmdbSettingsSection';
import { ImdbSettingsSection } from '@/components/settings/ImdbSettingsSection';
import { UpdatesSettingsSection } from '@/components/settings/UpdatesSettingsSection';
import { BackupSettingsSection } from '@/components/settings/BackupSettingsSection';
import { StorageSettingsSection } from '@/components/settings/StorageSettingsSection';
import { SettingsCard, settingsStyles } from '@/components/settings/SettingsCard';

const APP_VERSION = Constants.expoConfig?.version ?? '1.3.0';

export default function SettingsScreen() {
  const theme = useTheme();

  return (
    <Screen topPadding={0}>
      <TabScreenHeader
        eyebrow="Preferências"
        title="Configurações"
        subtitle="Aparência, notas do IMDb, atualizações, cache e seus backups"
      />

      <AppearanceSettingsSection />
      <ImdbSettingsSection />
      <UpdatesSettingsSection version={APP_VERSION} />
      <BackupSettingsSection version={APP_VERSION} />
      <StorageSettingsSection />
      <TmdbSettingsSection />

      <SettingsCard
        title="Sobre o Epilog"
        description="Um diário pessoal de filmes e séries, sem contas e sem sincronização em nuvem."
      >
        <View style={settingsStyles.statRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Versão do aplicativo
          </AppText>
          <AppText variant="bodyStrong">{APP_VERSION}</AppText>
        </View>
        <View style={settingsStyles.statRow}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Armazenamento
          </AppText>
          <AppText variant="bodyStrong">SQLite local</AppText>
        </View>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Seus dados ficam apenas neste dispositivo. Exporte backups regularmente antes de trocar
          de aparelho ou desinstalar o aplicativo.
        </AppText>
        <View style={[settingsStyles.credits, { borderTopColor: theme.colors.border }]}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            Este produto utiliza a API do TMDB, mas não é endossado ou certificado pelo TMDB.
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
    </Screen>
  );
}
