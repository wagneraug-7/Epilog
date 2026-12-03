import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ModalSheet } from '@/components/ui/ModalSheet';

export interface SeasonFormValues {
  /** `null` deixa o repositório derivar o nome (Temporada N ou Especiais). */
  name: string | null;
  /** Ausente = o repositório usa o próximo número regular disponível. */
  seasonNumber?: number;
}

export interface SeasonFormSheetProps {
  mode: 'add' | 'edit';
  initialName: string;
  /** Número sugerido na criação (próximo regular). Ignorado na edição. */
  initialSeasonNumber?: number;
  busy: boolean;
  /** Erro vindo do fluxo de persistência (ex.: temporada duplicada). */
  error: string | null;
  onSubmit: (values: SeasonFormValues) => void;
  onClose: () => void;
  /** Chamado ao editar qualquer campo, para o pai limpar erros de persistência. */
  onInputChange?: () => void;
  /** Presente apenas na edição: habilita "Excluir temporada". */
  onRequestDelete?: () => void;
}

function parseSeasonNumber(input: string): { value?: number; error: string | null } {
  const trimmed = input.trim();
  if (!trimmed) return { value: undefined, error: null };
  if (!/^\d+$/.test(trimmed)) {
    return { value: undefined, error: 'Use 0 para Especiais ou um número inteiro.' };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    return { value: undefined, error: 'Número de temporada inválido.' };
  }
  return { value, error: null };
}

/**
 * Formulário de criação/edição de temporada manual.
 *
 * Na criação aceita `Número da temporada`, inclusive `0` para Especiais;
 * vazio significa "próximo número regular". O nome é opcional na criação e
 * obrigatório na edição.
 */
export function SeasonFormSheet({
  mode,
  initialName,
  initialSeasonNumber,
  busy,
  error,
  onSubmit,
  onClose,
  onInputChange,
  onRequestDelete,
}: SeasonFormSheetProps) {
  const theme = useTheme();
  const [name, setName] = useState(initialName);
  const [seasonNumber, setSeasonNumber] = useState(
    initialSeasonNumber !== undefined ? String(initialSeasonNumber) : ''
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const isAdd = mode === 'add';
  const displayError = error ?? localError;

  const submit = () => {
    const trimmedName = name.trim();
    if (!isAdd && !trimmedName) {
      setLocalError('Informe um nome para a temporada.');
      return;
    }

    let parsedNumber: number | undefined;
    if (isAdd) {
      const result = parseSeasonNumber(seasonNumber);
      if (result.error) {
        setLocalError(result.error);
        return;
      }
      parsedNumber = result.value;
    }

    setLocalError(null);
    onSubmit({
      name: trimmedName ? trimmedName : null,
      ...(isAdd ? { seasonNumber: parsedNumber } : {}),
    });
  };

  return (
    <ModalSheet
      visible
      title={isAdd ? 'Adicionar temporada' : 'Editar temporada'}
      onClose={() => {
        if (busy) return;
        onClose();
      }}
      footer={
        <View style={styles.footer}>
          <Button
            label={isAdd ? 'Adicionar temporada' : 'Salvar alterações'}
            icon={isAdd ? 'add' : 'save-outline'}
            onPress={submit}
            loading={busy}
            fullWidth
          />
          {!isAdd && onRequestDelete ? (
            <Button
              label="Excluir temporada"
              icon="trash-outline"
              variant="danger"
              size="sm"
              onPress={onRequestDelete}
              fullWidth
            />
          ) : null}
        </View>
      }
    >
      {isAdd ? (
        <Input
          label="Número da temporada"
          value={seasonNumber}
          onChangeText={(value) => {
            setSeasonNumber(value);
            setLocalError(null);
            onInputChange?.();
          }}
          placeholder="Ex.: 2"
          keyboardType="number-pad"
          helper="Use 0 para Especiais. Deixe vazio para usar o próximo número livre."
        />
      ) : null}

      <Input
        label="Nome da temporada"
        required={!isAdd}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setLocalError(null);
          onInputChange?.();
        }}
        placeholder="Ex.: Temporada 2"
        helper={
          isAdd
            ? 'Opcional. Sem nome, usamos “Temporada N” ou “Especiais” para o número 0.'
            : undefined
        }
        error={displayError}
      />

      {isAdd ? (
        <AppText variant="caption" color={theme.colors.textMuted}>
          Depois de criar a temporada, adicione episódios na tela dela.
        </AppText>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: 8,
  },
});
