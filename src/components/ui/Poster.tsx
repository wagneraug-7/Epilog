import React, { useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { useCachedImage } from '@/hooks/useCachedImage';
import { initials, tmdbPosterUrl } from '@/utils/format';
import { AppText } from './AppText';

export interface PosterProps {
  posterPath: string | null | undefined;
  title: string;
  width: number;
  height: number;
  radius?: number;
  style?: ViewStyle;
  size?: 'w185' | 'w342' | 'w500';
}

export function Poster({
  posterPath,
  title,
  width,
  height,
  radius = 12,
  style,
  size = 'w342',
}: PosterProps) {
  const theme = useTheme();
  const remoteUri = tmdbPosterUrl(posterPath, size);
  // Resolve a imagem pelo cache em disco (funciona offline após o 1º acesso).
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
          backgroundColor: theme.colors.surfaceMuted,
          borderColor: theme.colors.border,
        },
        style,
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
          <Ionicons name="film-outline" size={22} color={theme.colors.textMuted} />
          <AppText
            variant="label"
            color={theme.colors.textMuted}
            align="center"
            numberOfLines={2}
          >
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
});
