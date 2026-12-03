import React, { useState } from 'react';

import { toErrorMessage } from '@/hooks/useAsyncData';
import { useThemeController } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/tokens';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import {
  InlineMessageView,
  SettingsCard,
  type InlineMessage,
} from '@/components/settings/SettingsCard';

const THEME_OPTIONS: { label: string; value: ThemeMode }[] = [
  { label: 'Escuro', value: 'dark' },
  { label: 'Claro', value: 'light' },
  { label: 'Sistema', value: 'system' },
];

/** Seção de aparência: escolha entre tema escuro, claro ou do sistema. */
export function AppearanceSettingsSection() {
  const { mode, setMode } = useThemeController();
  const [message, setMessage] = useState<InlineMessage | null>(null);

  const changeTheme = async (next: ThemeMode) => {
    setMessage(null);
    try {
      await setMode(next);
    } catch (error) {
      setMessage({ tone: 'error', text: toErrorMessage(error) });
    }
  };

  return (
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
      <InlineMessageView message={message} />
    </SettingsCard>
  );
}
