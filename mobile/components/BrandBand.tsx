import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PoofBandMascot } from '@/components/poof/PoofBandMascot';
import { colors, radius, spacing } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';

/** How far the page's rounded top edge overlaps the band. */
const LIP = spacing.space6;

/**
 * The solid Unifyd blue band at the top of the four tab pages (2026-12 colour revamp, Phase D; the AEON/ASNB method:
 * the brand colour frames every main page). It runs under the status bar and holds the page header in white; the
 * light page then starts with rounded top corners over the band's lower edge. Place it first in a scroll container
 * whose content has 24 pt side padding and no top padding (`bleed` cancels the side padding so the band is full width).
 * While the page is focused the status bar icons are white: a `StatusBar` rendered only then outranks the root layout's
 * dark one (an imperative style call was overridden by it on iOS), and unmounting it on blur restores the root style.
 */
/** `backdrop`: Home's band behind its sheet (2026-12-06): no side bleed and no lip; the sheet draws its own rounded top. */
/** `poof`: Poof (outlined in white, opens the chat) at the right of the title, in a taller band (2026-12-06). */
export function BrandBand({ children, testID = 'brand-band', backdrop = false, poof = false }: { children: ReactNode; testID?: string; backdrop?: boolean; poof?: boolean }) {
  const insets = useSafeAreaInsets();
  const { tokens } = useAppearance();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return (
    <View style={backdrop ? undefined : styles.bleed}>
      {focused && <StatusBar style="light" />}
      <View testID={testID} style={[styles.band, { paddingTop: insets.top + spacing.space2 }, backdrop && styles.backdropBand]}>
        {poof ? <View style={styles.poofRow}><View style={styles.poofTitle}>{children}</View><PoofBandMascot /></View> : children}
      </View>
      {!backdrop && <View style={[styles.lip, { backgroundColor: tokens.screenBackground }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -spacing.space6 },
  band: { backgroundColor: colors.brandBlue, paddingHorizontal: spacing.space6, paddingBottom: LIP + spacing.space4, gap: spacing.space3 },
  backdropBand: { paddingBottom: spacing.space4 },
  poofRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  poofTitle: { flex: 1 },
  lip: { height: LIP, marginTop: -LIP, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg },
});
