import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { STREAK_CHIP_HEIGHT, StreakChip } from '@/components/home/StreakStrip';
import { PoofBandMascot } from '@/components/poof/PoofBandMascot';
import type { BandPoofArt } from '@/components/poof/PoofBandMascot';
import { colors, radius, spacing } from '@/constants/theme';
import { useStreakCount } from '@/hooks/useStreak';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/LanguageProvider';

/** How far the page's rounded top edge overlaps the band. */
const LIP = spacing.space6;
/**
 * Poof band geometry (2026-12-06, owner requests: title centred with Poof; then a smaller Poof with optimum spacing).
 * Below the status bar: 12 top, then a 118 pt row, then the 24 pt lip = a 154 pt band.
 * Row: the 22 pt logo, 10 pt, the title block (title, 8 pt, streak chip) centred in what is left, 12 pt to the lip.
 * Poof (128 pt) starts 12 pt below the logo's top, so its cap ball sits beside the logo, the item beside the title,
 * and the face beside the chip (Wellbeing: beside the title); 106 pt of it shows above the lip.
 */
const POOF_TOP = spacing.space3;
const POOF_ROW = 118;
/** The logo's height (the mark is 377×360) and the space it takes above the title block. */
const LOGO = 22;
const LOGO_SPACE = LOGO + 10;

/**
 * The solid Unifyd blue band at the top of the four tab pages (2026-12 colour revamp, Phase D; the AEON/ASNB method:
 * the brand colour frames every main page). It runs under the status bar and holds the page header in white; the
 * light page then starts with rounded top corners over the band's lower edge. Place it first in a scroll container
 * whose content has 24 pt side padding and no top padding (`bleed` cancels the side padding so the band is full width).
 * While the page is focused the status bar icons are white: a `StatusBar` rendered only then outranks the root layout's
 * dark one (an imperative style call was overridden by it on iOS), and unmounting it on blur restores the root style.
 */
/** `backdrop`: Home's band behind its sheet (2026-12-06): no side bleed and no lip; the sheet draws its own rounded top. */
/** `poof`: the module's curated Poof (outlined in white, static, tilted, opens the chat) peeking in at the band's right edge, in a taller band of one fixed height; the title block is centred on Poof (2026-12-06). */
/** `streak` (with `poof`): the streak chip under the title, opening /streak (Finance and Studies only; owner decision 2026-12-06). */
export function BrandBand({ children, testID = 'brand-band', backdrop = false, poof, streak = false }: { children: ReactNode; testID?: string; backdrop?: boolean; poof?: BandPoofArt; streak?: boolean }) {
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
      <View testID={testID} style={[styles.band, { paddingTop: insets.top + (poof ? POOF_TOP : spacing.space2) }, backdrop && styles.backdropBand, poof && styles.poofBand]}>
        {poof ? <><View style={styles.poofRow}><BandLogo />{children}{streak && <BandStreak />}</View><PoofBandMascot art={poof} /></> : children}
      </View>
      {!backdrop && <View style={[styles.lip, { backgroundColor: tokens.screenBackground }]} />}
    </View>
  );
}

/**
 * The white Unifyd mark at the band's top left on Finance, Studies and Wellbeing (2026-12-06, owner request: the top felt
 * empty), level with the top of Poof, the same mark and tap as Home's logo (replays the welcome tour). It sits in the row's
 * top padding, so the title block below it keeps its place and stays centred on Poof.
 */
function BandLogo() {
  const { t } = useI18n();
  return <Pressable testID="band-logo" accessibilityRole="button" accessibilityLabel={t('welcome.openFromLogo')} onPress={() => router.push('/welcome')} hitSlop={10}
    style={({ pressed }) => [styles.logoButton, pressed && styles.logoPressed]}>
    <Image source={require('../assets/brand/unifyd-logo-mark.png')} resizeMode="contain" style={[styles.logo, { tintColor: colors.white }]} />
  </Pressable>;
}

/** The chip's place is held while the streak loads (and if it fails), so the band never changes height. */
function BandStreak() {
  const { session } = useAuth();
  const days = useStreakCount(session?.user.id);
  return <View style={styles.streakSlot}>{days !== null && <StreakChip testID="band-streak-chip" days={days} onPress={() => router.push('/streak')} />}</View>;
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -spacing.space6 },
  band: { backgroundColor: colors.brandBlue, paddingHorizontal: spacing.space6, paddingBottom: LIP + spacing.space4, gap: spacing.space3 },
  backdropBand: { paddingBottom: spacing.space4 },
  // Clips Poof where it hangs past the right edge; the row runs down to the lip, so no extra bottom space.
  poofBand: { overflow: 'hidden', paddingBottom: LIP },
  // One fixed height for every Poof band; the title (and the streak chip's place) centred in it, stopping short of Poof.
  // The logo takes the top LOGO_SPACE; the title block is centred in the rest, which is level with Poof's face.
  // Title and its streak chip 8 apart, so they read as one block; 12 from the chip to the lip.
  poofRow: { minHeight: POOF_ROW, paddingTop: LOGO_SPACE, paddingBottom: spacing.space3, gap: spacing.space2, paddingRight: 112, alignItems: 'flex-start', justifyContent: 'center' },
  logoButton: { position: 'absolute', top: 0, left: 0 },
  logo: { width: Math.round(LOGO * 377 / 360), height: LOGO },
  logoPressed: { opacity: 0.6 },
  streakSlot: { height: STREAK_CHIP_HEIGHT },
  lip: { height: LIP, marginTop: -LIP, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg },
});
