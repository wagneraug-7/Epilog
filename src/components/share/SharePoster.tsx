import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useCachedImage } from '@/hooks/useCachedImage';
import { AppText } from '@/components/ui/AppText';
import { initials, tmdbPosterUrl } from '@/utils/format';
import { SHARE_COLORS } from './theme';

export interface SharePosterProps {
  posterPath?: string | null;
  title: string;
  width: number;
  height: number;
  radius?: number;
}

/**
 * Pôster usado dentro dos cards compartilháveis.
 *
 * Reproduz o cache offline do `Poster` padrão, mas com superfícies fixas da
 * identidade Obsidiana — o card não deve mudar de cor com o tema do app.
 */
export function SharePoster({
  posterPath,
  title,
  width,
  height,
  radius = 12,
}: SharePosterProps) {
  const remoteUri = tmdbPosterUrl(posterPath, 'w342');
  const { uri } = useCachedImage(remoteUri);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const showImage = Boolean(uri) && failedUri !== uri;

  return (
    <View
      style={[
        styles.container,
        {
          width,
          height,
          borderRadius: radius,
        },
      ]}
    >
      {showImage ? (
        <Image
          accessibilityIgnoresInvertColors
          accessible={false}
          source={{ uri: uri as string }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <View style={styles.fallback}>
          <AppText variant="label" color={SHARE_COLORS.textMuted} align="center">
            {initials(title)}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: SHARE_COLORS.cardElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: SHARE_COLORS.border,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
});
