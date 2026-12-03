import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useTheme } from '@/theme/ThemeProvider';
import { useCachedImage } from '@/hooks/useCachedImage';
import { tmdbStillUrl, type TmdbStillSize } from '@/utils/format';
import { AppText } from './AppText';

export interface EpisodeStillProps {
  stillPath: string | null | undefined;
  size?: TmdbStillSize;
  width?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Still horizontal (16:9) de um episódio, com fallback limpo quando a imagem
 * não existe ou falha ao carregar (offline, CDN indisponível etc.).
 */
export function EpisodeStill({
  stillPath,
  size = 'w300',
  width = '100%',
  radius = 12,
  style,
}: EpisodeStillProps) {
  const theme = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const remoteUri = tmdbStillUrl(stillPath, size);
  // Resolve a imagem pelo cache em disco (funciona offline após o 1º acesso).
  const { uri, loading } = useCachedImage(remoteUri);
  const showImage = Boolean(uri) && failedUri !== uri;

  return (
    <View
      style={[
        styles.container,
        {
          width,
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
        <View
          style={styles.fallback}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {loading ? (
            <ActivityIndicator size="small" color={theme.colors.textMuted} />
          ) : (
            <>
              <Ionicons name="image-outline" size={18} color={theme.colors.textMuted} />
              <AppText
                variant="caption"
                color={theme.colors.textMuted}
                align="center"
                numberOfLines={1}
              >
                Sem imagem
              </AppText>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    aspectRatio: 16 / 9,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 6,
  },
});
