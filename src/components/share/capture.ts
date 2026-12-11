import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

/** Fator de ampliação da captura para gerar imagens nítidas em telas grandes. */
const CAPTURE_SCALE = 3;

/** Alvo aceito pelo `captureRef` (ref nativa de uma `View`). */
type CaptureTarget = Parameters<typeof captureRef>[0];

export interface ShareCapturedViewOptions {
  dialogTitle: string;
  /** Dimensões medidas do card. Zero significa "usar o tamanho nativo da view". */
  width?: number;
  height?: number;
}

/**
 * Captura uma view como PNG de alta resolução e abre o menu nativo de
 * compartilhamento.
 *
 * O card precisa estar montado e visível na tela: o modal de prévia é
 * justamente a área capturada.
 */
export async function shareCapturedView(
  ref: CaptureTarget,
  { dialogTitle, width = 0, height = 0 }: ShareCapturedViewOptions
): Promise<void> {
  const useScaledSize = width > 0 && height > 0;
  const uri = await captureRef(ref, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    ...(useScaledSize
      ? {
          width: Math.round(width * CAPTURE_SCALE),
          height: Math.round(height * CAPTURE_SCALE),
        }
      : {}),
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('O compartilhamento não está disponível neste dispositivo.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'image/png',
    UTI: 'public.png',
    dialogTitle,
  });
}
