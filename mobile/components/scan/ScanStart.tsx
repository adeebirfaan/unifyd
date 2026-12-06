import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { buttonColors, buttonStyle } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type ScanStartError = { message: string; canRetry: boolean };

type IconName = keyof typeof Ionicons.glyphMap;
const TIPS: readonly { icon: IconName; key: TranslationKey }[] = [
  { icon: 'sunny-outline', key: 'scan.tipLight' },
  { icon: 'expand-outline', key: 'scan.tipWhole' },
  { icon: 'phone-portrait-outline', key: 'scan.tipScreenshot' },
];

/**
 * Step 1 (refined 2026-12-06 to match the other Finance screens): the title on its own at the top left, a scan-frame
 * picture (corner brackets around a receipt, the one brand-blue element), three short tips for a clear photo, one quiet
 * privacy line, then pill buttons at the bottom in thumb reach. An error appears as one row above the buttons, which stay usable.
 */
export function ScanStart({ busy, error, onBack, onCamera, onLibrary, onManual, onRetry }: {
  busy: boolean; error: ScanStartError | null;
  onBack: () => void; onCamera: () => void; onLibrary: () => void; onManual: () => void; onRetry: () => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const corner = (position: object) => <View style={[styles.corner, { borderColor: tokens.brandBlue }, position]} />;
  return <View testID="scan-start" style={[styles.fill, { paddingTop: insets.top + spacing.space2, paddingBottom: Math.max(insets.bottom, spacing.space3) + spacing.space2 }]}>
    <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}><Ionicons name="arrow-back" size={22} color={tokens.screenText} /></Pressable>
    <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('scan.title')}</Text>

    {/* Scrolls only on a short phone, so the buttons always stay in reach. */}
    <ScrollView style={styles.middle} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      {/* Decorative: a receipt inside a scan frame. */}
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.frame, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        {corner(styles.topLeft)}{corner(styles.topRight)}{corner(styles.bottomLeft)}{corner(styles.bottomRight)}
        <View style={[styles.receipt, { backgroundColor: tokens.cardElevated }]}>
          <Ionicons name="receipt-outline" size={40} color={tokens.brandBlue} />
        </View>
        <View style={[styles.scanLine, { backgroundColor: tokens.brandBlue }]} />
      </View>

      <View style={[styles.tips, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        {TIPS.map((tip, index) => <View key={tip.key} style={[styles.tip, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }]}>
          <View style={[styles.tipIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name={tip.icon} size={17} color={tokens.brandCyan} /></View>
          <Text style={[styles.tipText, { color: tokens.cardText }]}>{t(tip.key)}</Text>
        </View>)}
      </View>

      <View style={styles.privacy}>
        <Ionicons name="lock-closed-outline" size={14} color={tokens.mutedText} />
        <Text testID="scan-privacy" style={[styles.privacyText, { color: tokens.mutedText }]}>{t('scan.privacy')}</Text>
      </View>
    </ScrollView>

    <View style={styles.actions}>
      {error && <View testID="scan-error" style={[styles.error, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle-outline" size={20} color={tokens.cardErrorText} />
          <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.cardText }]}>{error.message}</Text>
        </View>
        {error.canRetry && <Pressable testID="scan-error-retry" accessibilityRole="button" onPress={onRetry} style={[buttonStyle('secondary', tokens), styles.retry]}>
          <Ionicons name="refresh" size={18} color={buttonColors('secondary', tokens).text} /><Text style={[styles.buttonText, { color: buttonColors('secondary', tokens).text }]}>{t('scan.retry')}</Text>
        </Pressable>}
      </View>}
      <Pressable testID="scan-camera" accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onCamera}
        style={({ pressed }) => [buttonStyle('primary', tokens), styles.button, (pressed || busy) && styles.dimmed]}>
        {busy ? <ActivityIndicator color={colors.white} /> : <><Ionicons name="camera-outline" size={20} color={colors.white} /><Text style={[styles.buttonText, { color: colors.white }]}>{t('scan.camera')}</Text></>}
      </Pressable>
      <Pressable testID="scan-library" accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onLibrary}
        style={({ pressed }) => [buttonStyle('secondary', tokens, true), styles.button, (pressed || busy) && styles.dimmed]}>
        <Ionicons name="images-outline" size={20} color={buttonColors('secondary', tokens, true).text} /><Text style={[styles.buttonText, { color: buttonColors('secondary', tokens, true).text }]}>{t('scan.library')}</Text>
      </Pressable>
      <Pressable testID="scan-manual" accessibilityRole="button" onPress={onManual} style={styles.manual}>
        <Text style={[styles.manualText, { color: tokens.pageAccent }]}>{t('scan.manual')}</Text>
      </Pressable>
    </View>
  </View>;
}

const BRACKET = 26;
const styles = StyleSheet.create({
  fill: { flex: 1, paddingHorizontal: spacing.space6, width: '100%', maxWidth: 568, alignSelf: 'center' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space2, marginBottom: spacing.space2 },
  title: { ...typography.screenTitle },
  middle: { flex: 1, marginHorizontal: -spacing.space6 },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.space6, gap: spacing.space4, paddingVertical: spacing.space4 },
  frame: { height: 168, borderWidth: 1, borderRadius: radius.radiusLg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  corner: { position: 'absolute', width: BRACKET, height: BRACKET, borderColor: colors.white },
  topLeft: { top: 18, left: 18, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  topRight: { top: 18, right: 18, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  bottomLeft: { bottom: 18, left: 18, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  bottomRight: { bottom: 18, right: 18, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  receipt: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  scanLine: { position: 'absolute', left: 44, right: 44, height: 2, borderRadius: 1, opacity: 0.5 },
  tips: { borderWidth: 1, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4 },
  tip: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space2 },
  tipIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tipText: { ...typography.body, fontSize: 15, lineHeight: 20, flex: 1 },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space1 },
  privacyText: { ...typography.label, fontWeight: '500', lineHeight: 18, flexShrink: 1, textAlign: 'center' },
  actions: { gap: spacing.space2 },
  error: { borderWidth: 1, borderRadius: radius.radiusMd, padding: spacing.space4, gap: spacing.space3, marginBottom: spacing.space1 },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.space2 },
  errorText: { ...typography.body, lineHeight: 22, flex: 1 },
  retry: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, alignSelf: 'flex-start', paddingHorizontal: spacing.space4 },
  button: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2, paddingHorizontal: spacing.space5 },
  buttonText: { ...typography.body, fontWeight: '600' },
  dimmed: { opacity: 0.7 },
  manual: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  manualText: { ...typography.body, fontWeight: '600' },
});
