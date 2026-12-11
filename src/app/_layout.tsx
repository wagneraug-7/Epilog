import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DatabaseProvider, useDatabase } from '@/database/DatabaseProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/layout/Screen';
import { EmptyState } from '@/components/ui/EmptyState';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <DatabaseProvider>
        {/* O tema precisa envolver o gate: carregamento e erro usam componentes temáticos. */}
        <ThemeProvider>
          <DatabaseGate />
        </ThemeProvider>
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}

function DatabaseGate() {
  const { status, error, retry } = useDatabase();
  const theme = useTheme();

  if (status === 'loading') {
    return (
      <View style={[styles.loading, { backgroundColor: theme.colors.background }]}>
        <AppText variant="display">Epilog</AppText>
        <AppText variant="caption" color={theme.colors.textMuted}>
          Preparando sua biblioteca…
        </AppText>
        <ActivityIndicator color={theme.colors.accent} style={styles.spinner} />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <Screen>
        <View style={styles.errorWrapper}>
          <EmptyState
            icon="server-outline"
            title="Não foi possível abrir sua biblioteca"
            message={error ?? 'O banco de dados local não pôde ser iniciado.'}
            actionLabel="Tentar novamente"
            onActionPress={retry}
          />
          <AppText variant="caption" color={theme.colors.textMuted} align="center">
            Verifique o espaço disponível no aparelho e tente novamente.
          </AppText>
        </View>
      </Screen>
    );
  }

  return <ThemedApp />;
}

function ThemedApp() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="leaderboard" options={{ title: 'Ranking' }} />
        <Stack.Screen name="reviews" options={{ title: 'Resenhas' }} />
        {/* Telas de detalhe mantêm o topo limpo: o título da obra aparece no corpo. */}
        <Stack.Screen name="movie/[id]" options={{ title: '' }} />
        <Stack.Screen name="series/[id]" options={{ title: '' }} />
        <Stack.Screen name="series/[id]/season/[seasonId]" options={{ title: '' }} />
        <Stack.Screen name="preview" options={{ title: '' }} />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  spinner: {
    marginTop: 14,
  },
  errorWrapper: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
  },
});
