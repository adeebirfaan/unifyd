import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentRef } from 'react';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { PaymentRequestPicture } from '@/components/finance/PaymentRequestPicture';
import { Screen } from '@/components/Screen';
import { radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { readPaymentQr } from '@/lib/paymentQrStorage';
import type { SavedPaymentQr } from '@/lib/paymentQrStorage';
import { sharePicture } from '@/lib/sharePicture';
import { SPLIT_BILL_COLUMNS } from '@/lib/splitBills';
import type { SplitBillRecord } from '@/lib/splitBills';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type LoadState = 'loading' | 'ready' | 'error' | 'notFound';

/**
 * Preview and share one person's payment request (2026-12-22): a Unifyd picture with their share and the student's own QR.
 * Unifyd sends nothing itself: Share opens the phone's share menu and the student picks the app and the chat.
 */
export default function SplitRequestScreen() {
  const { bill: billId, person: personId } = useLocalSearchParams<{ bill?: string; person?: string }>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [state, setState] = useState<LoadState>('loading');
  const [bill, setBill] = useState<SplitBillRecord | null>(null);
  const [qr, setQr] = useState<SavedPaymentQr | null>(null);
  const [qrReady, setQrReady] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const requestVersion = useRef(0);
  const picture = useRef<ComponentRef<typeof View>>(null);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setState('loading');
    setQrReady(false);
    setImageError(false);
    setShareError(false);
    if (!userId) { setState('error'); return; }
    if (!billId || !personId) { setState('notFound'); return; }
    try {
      const [saved, { data, error }] = await Promise.all([
        readPaymentQr(userId),
        supabase.from('split_bills').select(SPLIT_BILL_COLUMNS).eq('id', billId).eq('user_id', userId).maybeSingle(),
      ]);
      if (version !== requestVersion.current) return;
      if (error) throw error;
      setQr(saved);
      setBill(data as SplitBillRecord | null);
      setState(data ? 'ready' : 'notFound');
    } catch { if (version === requestVersion.current) setState('error'); }
  }, [billId, personId, userId]);

  // Runs again on return from "My payment QR", so a new QR shows at once.
  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++requestVersion.current; };
  }, [load]));

  async function share(name: string) {
    if (sharing) return;
    setSharing(true);
    setShareError(false);
    try { await sharePicture(picture, t('request.shareTitle', { name })); }
    catch { setShareError(true); }
    finally { setSharing(false); }
  }

  // Someone already marked paid (or yourself) has nothing to be asked for.
  const person = bill?.split_bill_participants.find((entry) => entry.id === personId && !entry.is_self && !entry.is_settled);
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];
  const openQr = () => router.push('/payment-qr');

  return <Screen>
    <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
      <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
    </Pressable>
    <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('request.title')}</Text>
    {state === 'loading' ? <ActivityIndicator size="large" color={tokens.brandCyan} accessibilityLabel={t('split.detailLoading')} />
      : state === 'error' ? <View style={card}>
        <Text accessibilityRole="alert" style={[styles.cardTitle, { color: tokens.cardText }]}>{t('request.loadError')}</Text>
        <View style={styles.fullWidth}><PrimaryButton onPress={() => { void load(); }}>{t('split.retry')}</PrimaryButton></View>
      </View>
        : !bill || !person ? <View style={card}><Text testID="request-none" style={[styles.cardTitle, { color: tokens.cardText }]}>{t('request.none')}</Text></View>
          : !qr ? <View testID="request-needs-qr" style={card}>
            <View style={[styles.iconCircle, { backgroundColor: tokens.cardElevated }]}><Ionicons name="qr-code-outline" size={30} color={tokens.pageAccent} /></View>
            <Text style={[styles.cardTitle, { color: tokens.cardText }]}>{t('request.needQr')}</Text>
            <Text style={[styles.body, { color: tokens.cardMutedText }]}>{t('request.needQrBody')}</Text>
            <View style={styles.fullWidth}><PrimaryButton onPress={openQr}>{t('request.addQr')}</PrimaryButton></View>
          </View>
            : <View style={styles.ready}>
              <View style={[styles.frame, { borderColor: tokens.border }]}>
                <PaymentRequestPicture ref={picture} person={person.participant_name} title={bill.title} share={Number(person.share_amount)} total={Number(bill.total_amount)}
                  people={bill.split_bill_participants.length} billDate={bill.bill_date} qr={qr} onReady={() => setQrReady(true)} onError={() => setImageError(true)} />
              </View>
              {(shareError || imageError) && <Text accessibilityRole="alert" style={[styles.note, { color: tokens.errorText }]}>{t(imageError ? 'request.imageError' : 'request.shareError')}</Text>}
              <AppButton testID="request-share" icon="share-outline" label={t('request.share')} loading={sharing} disabled={!qrReady} onPress={() => { void share(person.participant_name); }} />
              <AppButton testID="request-change-qr" variant="text" onPage label={t('request.changeQr')} onPress={openQr} />
              <Text style={[styles.note, { color: tokens.mutedText }]}>{t('request.note', { name: person.participant_name })}</Text>
            </View>}
  </Screen>;
}

const styles = StyleSheet.create({
  back: { width: 44, height: 44, justifyContent: 'center', marginBottom: spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space5 },
  card: { alignItems: 'flex-start', borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5, gap: spacing.space3 },
  cardTitle: { ...typography.sectionTitle, lineHeight: 27 }, body: { ...typography.body, lineHeight: 23 }, fullWidth: { width: '100%', marginTop: spacing.space2 },
  iconCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  ready: { gap: spacing.space3 },
  // The rounded corners belong to the preview only; the shared picture itself is a plain rectangle.
  frame: { borderWidth: 1, borderRadius: radius.radiusLg, overflow: 'hidden', marginBottom: spacing.space2 },
  note: { ...typography.label, lineHeight: 19, textAlign: 'center' },
});
