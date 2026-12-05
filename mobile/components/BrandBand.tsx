import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/** How far the page's rounded top edge overlaps the band. */
const LIP = spacing.space6;

/**
 * The solid Unifyd blue band at the top of the four tab pages (2026-12 colour revamp, Phase D; the AEON/ASNB method:
 * the brand colour frames every main page). It runs under the status bar and holds the page header in white; the
 * light page then starts with rounded top corners over the band's lower edge. Place it first in a scroll container
 * whose content has 24 pt side padding and no top padding (`bleed` cancels the side padding so the band is full width).
 * While the page is focused the status bar icons are white.
 */
export function BrandBand({ children, testID = 'brand-band' }: { children: ReactNode; testID?: string }) {
  const insets = useSafeAreaInsets();
  const { mode, tokens } = useAppearance();
  useFocusEffect(useCallback(() => {
    setStatusBarStyle('light');
    return () => setStatusBarStyle(mode === 'light' ? 'dark' : 'light');
  }, [mode]));
  return (
    <View style={styles.bleed}>
      <View testID={testID} style={[styles.band, { paddingTop: insets.top + spacing.space4 }]}>{children}</View>
      <View style={[styles.lip, { backgroundColor: tokens.screenBackground }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -spacing.space6 },
  band: { backgroundColor: colors.brandBlue, paddingHorizontal: spacing.space6, paddingBottom: LIP + spacing.space4, gap: spacing.space3 },
  lip: { height: LIP, marginTop: -LIP, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg },
});
