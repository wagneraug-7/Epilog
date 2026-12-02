import React from 'react';
import { router } from 'expo-router';

import { Screen } from '@/components/layout/Screen';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NotFoundScreen() {
  return (
    <Screen>
      <EmptyState
        icon="compass-outline"
        title="Página não encontrada"
        message="O endereço que você tentou abrir não existe no Epilog."
        actionLabel="Voltar ao início"
        onActionPress={() => router.replace('/')}
      />
    </Screen>
  );
}
