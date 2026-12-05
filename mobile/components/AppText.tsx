import { isLoaded } from 'expo-font';
import { createContext, useContext } from 'react';
import type { ComponentProps } from 'react';
import { Platform, StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

import { fonts } from '@/constants/theme';

// Unifyd's text font (Geist) is bundled as one file per weight, because Android cannot pick a weight
// from one family name. Screens keep writing fontWeight; these drop-in Text and TextInput turn it into
// the matching file. Text that already names a fontFamily (Geist Mono money numbers) is left alone.
const WEB = Platform.OS === 'web';
let fontReady = false;

function familyFor(weight: TextStyle['fontWeight']): string {
  const value = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 400 : Number(weight);
  const family = value >= 700 ? fonts.bold : value >= 600 ? fonts.semiBold : value >= 500 ? fonts.medium : fonts.regular;
  return WEB ? `${family}, system-ui, sans-serif` : family;
}

/** The font style for a weight, for the few places that cannot use Text below (Animated.Text). */
export function appFont(weight?: TextStyle['fontWeight']): TextStyle {
  // If the files ever failed to load, the system font stays (an unknown family name would warn on iOS).
  if (!fontReady) fontReady = isLoaded(fonts.regular);
  return fontReady ? { fontFamily: familyFor(weight), fontWeight: 'normal' } : {};
}

// Nested text inherits its parent's font; it only gets its own file when it sets its own weight.
const InsideText = createContext(false);

function withFont(style: StyleProp<TextStyle>, nested: boolean): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily || (nested && flat.fontWeight == null)) return style;
  return [style, appFont(flat.fontWeight)];
}

export function Text({ style, children, ...props }: ComponentProps<typeof RNText>) {
  const nested = useContext(InsideText);
  const plain = typeof children === 'string' || typeof children === 'number';
  return <RNText {...props} style={withFont(style, nested)}>{plain ? children : <InsideText.Provider value>{children}</InsideText.Provider>}</RNText>;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={withFont(style, false)} />;
}
