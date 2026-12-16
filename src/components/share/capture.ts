import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

const CAPTURE_SCALE = 3;

type CaptureTarget = Parameters<typeof captureRef>[0];

export interface ShareCapturedViewOptions {
  dialogTitle: string;
  width?: number;
  height?: number;
}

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
