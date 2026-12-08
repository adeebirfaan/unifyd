import { Image, StyleSheet } from 'react-native';
import type { ImageSourcePropType } from 'react-native';

import type { StickerId } from '@/lib/journal';

/** The bundled sticker artwork (2026-12-08). To add a sticker: add its file here and its id to STICKER_IDS in lib/journal. */
export const STICKER_SOURCES: Record<StickerId, ImageSourcePropType> = {
  'poof-happy': require('../../assets/stickers/poof-happy.png'),
  moon: require('../../assets/stickers/moon.png'),
  love: require('../../assets/stickers/love.png'),
  star: require('../../assets/stickers/star.png'),
  rainbow: require('../../assets/stickers/rainbow.png'),
  sunflower: require('../../assets/stickers/sunflower.png'),
  ribbon: require('../../assets/stickers/ribbon.png'),
  pingu: require('../../assets/stickers/pingu.png'),
  pencil: require('../../assets/stickers/pencil.png'),
  plane: require('../../assets/stickers/plane.png'),
  motorcycle: require('../../assets/stickers/motorcycle.png'),
  'nasi-lemak': require('../../assets/stickers/nasi-lemak.png'),
  'teh-tarik': require('../../assets/stickers/teh-tarik.png'),
};

/** A decorative sticker; unknown ids draw nothing. */
export function JournalSticker({ id, size = 32 }: { id: string; size?: number }) {
  const source = (STICKER_SOURCES as Record<string, ImageSourcePropType | undefined>)[id];
  if (!source) return null;
  return <Image source={source} resizeMode="contain" accessibilityIgnoresInvertColors style={[styles.image, { width: size, height: size }]} />;
}

const styles = StyleSheet.create({ image: { flexShrink: 0 } });
