import React, { useRef, useState } from 'react';
import { StyleSheet, Switch, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { toErrorMessage } from '@/hooks/useAsyncData';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { shareCapturedView } from './capture';
import { ShareCard } from './ShareCard';
import type { ShareReviewData } from './types';

export interface ShareReviewSheetProps {
  data: ShareReviewData;
  onClose: () => void;
}

/**
 * Prévia e exportação de uma avaliação como imagem.
 *
 * O switch permite incluir ou não a resenha escrita. A captura usa o card
 * renderizado dentro do próprio modal, em PNG de alta resolução.
 */
export function ShareReviewSheet({ data, onClose }: ShareReviewSheetProps) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.max(220, Math.min(340, windowWidth - 80));

  const hasNotes = Boolean(data.notes?.trim());
  const [includeNotes, setIncludeNotes] = useState(hasNotes);
  const [cardSize, setCardSize] = useState({ width: cardWidth, height: 0 });
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View> | null>(null);

  const share = async () => {
    setSharing(true);
    setError(null);
    try {
      await shareCapturedView(cardRef, {
        dialogTitle: 'Compartilhar avaliação',
        width: cardSize.width,
        height: cardSize.height,
      });
    } catch (cause) {
      setError(toErrorMessage(cause));
    } finally {
      setSharing(false);
    }
  };

  return (
    <ModalSheet
      visible
      title="Compartilhar avaliação"
      onClose={onClose}
      footer={
        <Button
          label="Compartilhar imagem"
          icon="share-social-outline"
          onPress={share}
          loading={sharing}
          fullWidth
        />
      }
    >
      <View
        ref={cardRef}
        collapsable={false}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setCardSize({ width, height });
        }}
        style={[styles.preview, { width: cardWidth }]}
      >
        <ShareCard data={data} width={cardWidth} includeNotes={includeNotes} />
      </View>

      {hasNotes ? (
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <AppText variant="bodyStrong">Incluir resenha escrita</AppText>
            <AppText variant="caption" color={theme.colors.textMuted}>
              A resenha aparece abaixo da nota no card compartilhado.
            </AppText>
          </View>
          <Switch
            accessibilityLabel="Incluir resenha escrita na imagem"
            value={includeNotes}
            onValueChange={setIncludeNotes}
            trackColor={{
              false: theme.colors.borderStrong,
              true: theme.colors.accent,
            }}
            thumbColor={theme.colors.text}
          />
        </View>
      ) : null}

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.colors.dangerSoft }]}
        >
          <AppText variant="caption" color={theme.colors.danger}>
            {error}
          </AppText>
        </View>
      ) : null}

      <AppText variant="caption" color={theme.colors.textMuted}>
        A imagem é gerada no aparelho e não é enviada para nenhum servidor. Você escolhe o
        aplicativo no menu de compartilhamento.
      </AppText>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignSelf: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  errorBox: {
    borderRadius: 12,
    padding: 12,
  },
});
