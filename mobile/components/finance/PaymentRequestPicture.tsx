import type { ComponentRef, Ref } from 'react';
import { Image, View } from 'react-native';

import { Text } from '@/components/AppText';
import { FinanceNumber } from '@/components/FinanceNumber';
import { colors, spacing } from '@/constants/theme';
import { formatExpenseDate, formatRinggit } from '@/lib/expenseHistory';
import { fitInside } from '@/lib/paymentQr';
import type { SavedPaymentQr } from '@/lib/paymentQrStorage';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const QR_BOX = { width: 232, height: 280 };
const DOTS = Array.from({ length: 28 }, (_, index) => index);

/**
 * The picture a student shares to ask for one person's share (2026-12-22): Unifyd header, who and how much, then the
 * student's own QR as cut from their photo, on plain white so it scans. `ref` is the view that becomes the PNG, so it has square
 * corners (chat apps turn see-through corners black) and fixed text sizes (the reader's phone, not the sender's, matters).
 */
export function PaymentRequestPicture({ ref, person, title, share, total, people, billDate, qr, onReady, onError }: {
  ref?: Ref<ComponentRef<typeof View>>; person: string; title: string; share: number; total: number; people: number; billDate: string; qr: SavedPaymentQr; onReady: () => void; onError: () => void;
}) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const amount = formatRinggit(share);
  return <View ref={ref} collapsable={false} testID="request-picture" style={styles.picture}>
    <View style={styles.header}>
      <Image source={require('../../assets/brand/unifyd-logo-mark.png')} resizeMode="contain" style={styles.logo} />
      <Text allowFontScaling={false} style={styles.brand}>Unifyd</Text>
      <Text allowFontScaling={false} style={styles.date}>{formatExpenseDate(billDate, language)}</Text>
    </View>
    <View style={styles.body}>
      <View style={styles.intro}>
        <View style={styles.introText}>
          <Text allowFontScaling={false} numberOfLines={2} style={[styles.line, { color: tokens.cardMutedText }]}>{t('request.greeting', { name: person })}</Text>
          <Text allowFontScaling={false} numberOfLines={2} style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
        </View>
        <Image source={require('../../assets/mascots/poof/poof-finance.png')} resizeMode="contain" style={styles.poof} />
      </View>
      <FinanceNumber fit allowFontScaling={false} testID="request-amount" style={[styles.amount, { color: tokens.pageAccent }]}>{amount}</FinanceNumber>
      <Text allowFontScaling={false} style={[styles.line, { color: tokens.cardMutedText }]}>{t('request.total', { total: formatRinggit(total), count: people })}</Text>
      <View style={styles.dots}>{DOTS.map((dot) => <View key={dot} style={[styles.dot, { backgroundColor: tokens.border }]} />)}</View>
      <View style={styles.qrBlock}>
        <Image testID="request-qr" source={{ uri: qr.uri }} resizeMode="contain" accessibilityLabel={t('qr.imageA11y')} onLoad={onReady} onError={onError} style={fitInside(qr, QR_BOX)} />
        <Text allowFontScaling={false} numberOfLines={2} style={[styles.name, { color: tokens.cardText }]}>{qr.name}</Text>
        <Text allowFontScaling={false} style={[styles.hint, { color: tokens.cardMutedText }]}>{t('request.scanHint', { amount })}</Text>
      </View>
    </View>
  </View>;
}

// Plain objects, not StyleSheet.create: the web picture-maker copies inline styles but misses freshly added style sheets.
const styles = {
  picture: { backgroundColor: colors.white },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2, backgroundColor: colors.brandBlue, paddingHorizontal: spacing.space5, paddingVertical: spacing.space4 },
  logo: { width: 25, height: 24, tintColor: colors.white },
  brand: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.white },
  date: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.white },
  body: { padding: spacing.space5 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  introText: { flex: 1, gap: 2 },
  line: { fontSize: 14, lineHeight: 20 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  poof: { width: 80, height: 64 },
  amount: { fontSize: 38, marginTop: spacing.space2 },
  dots: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: spacing.space5 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  qrBlock: { alignItems: 'center' },
  name: { fontSize: 17, lineHeight: 23, fontWeight: '700', textAlign: 'center', marginTop: spacing.space3 },
  hint: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: spacing.space1, maxWidth: 300 },
} as const;
