import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { FormField } from '@/components/auth/FormField';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { Screen } from '@/components/Screen';
import type { TranslationKey } from '@/constants/i18n';
import { radius, spacing, typography } from '@/constants/theme';
import { cropToQr, dropTempPicture } from '@/lib/cropQr';
import { QR_SHARP_SIDE, fitInside, isQrLargeEnough, validateQrName } from '@/lib/paymentQr';
import { readPaymentQr, removePaymentQr, savePaymentQr } from '@/lib/paymentQrStorage';
import type { PickedQr } from '@/lib/paymentQrStorage';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const PREVIEW_BOX = { width: 220, height: 260 };

/**
 * "My payment QR" (Split bills, 2026-12-22): the student's own bank or DuitNow QR and the name shown under it, saved on
 * this phone only. Used by the request picture (`/split-request`).
 */
export default function PaymentQrScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saved, setSaved] = useState(false);
  const [image, setImage] = useState<PickedQr | null>(null);
  const [picked, setPicked] = useState(false);
  // No QR was found in the new picture, so all of it would be shared: saving it needs a clear yes.
  const [whole, setWhole] = useState(false);
  const [confirmingWhole, setConfirmingWhole] = useState(false);
  const temp = useRef<string | null>(null);
  const open = useRef(true);
  const copying = useRef(false);
  const [name, setName] = useState('');
  const [imageError, setImageError] = useState<TranslationKey | null>(null);
  const [nameError, setNameError] = useState<TranslationKey | null>(null);
  const [picking, setPicking] = useState(false);
  const [finding, setFinding] = useState(false);
  const [imageHint, setImageHint] = useState<TranslationKey>('qr.checkHint');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    readPaymentQr(userId).then((found) => {
      if (!live) return;
      if (found) { setSaved(true); setImage(found); setName(found.name); }
      setState('ready');
    }).catch(() => { if (live) setState('error'); });
    return () => { live = false; };
  }, [userId]);

  // The picked copy is temporary: saving makes its own copy, and leaving without saving must not leave one behind.
  useEffect(() => {
    open.current = true;
    // While a save is still copying the picture, save() deletes it afterwards instead.
    return () => { open.current = false; if (!copying.current) dropTemp(); };
  }, []);

  function dropTemp() {
    if (temp.current) dropTempPicture(temp.current);
    temp.current = null;
  }

  async function pick() {
    if (picking) return;
    setPicking(true);
    setImageError(null);
    try {
      // No crop step: the iPhone's returns a smaller, blurrier copy. The QR is cut out of the original photo instead.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], quality: 1,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return;
      setFinding(true);
      const original = { uri: asset.uri, width: asset.width, height: asset.height };
      const cropped = await cropToQr(original);
      // A QR that was read from the photo works even when it is small. Without one, only the picture's size can be judged.
      const tooSmall = !cropped && !isQrLargeEnough(original);
      if (cropped || tooSmall || !open.current) dropTempPicture(original.uri);
      if (!open.current) { if (cropped) dropTempPicture(cropped.uri); return; }
      if (tooSmall) { setImageError('qr.tooSmall'); return; }
      const next = cropped ?? original;
      dropTemp();
      temp.current = next.uri;
      setImage(next);
      setWhole(!cropped);
      setImageHint(!cropped ? 'qr.notFound' : Math.min(cropped.width, cropped.height) < QR_SHARP_SIDE ? 'qr.blurry' : 'qr.checkHint');
      setPicked(true);
    } catch { setImageError('qr.pickError'); }
    finally { setPicking(false); setFinding(false); }
  }

  async function save(wholeConfirmed = false) {
    if (!userId || saving || picking) return;
    const wrongName = validateQrName(name);
    setNameError(wrongName === 'required' ? 'qr.nameRequired' : wrongName === 'tooLong' ? 'qr.nameTooLong' : null);
    if (!image) setImageError('qr.imageRequired');
    if (wrongName || !image) return;
    if (picked && whole && !wholeConfirmed) { setSaveError(false); setConfirmingWhole(true); return; }
    setSaving(true);
    setSaveError(false);
    copying.current = true;
    const ok = await savePaymentQr(userId, name, picked ? image : null);
    copying.current = false;
    // The student already went back: only tidy up, and do not close the screen they are on now.
    if (!open.current) { dropTemp(); return; }
    setSaving(false);
    setConfirmingWhole(false);
    if (ok) router.back(); else setSaveError(true);
  }

  async function remove() {
    if (!userId || saving) return;
    setSaving(true);
    setSaveError(false);
    const ok = await removePaymentQr(userId);
    if (!open.current) return;
    setSaving(false);
    if (ok) { setConfirming(false); router.back(); } else setSaveError(true);
  }

  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
      <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t('qr.title')}</Text>
      {state === 'loading' ? <ActivityIndicator color={tokens.brandCyan} /> : state === 'error' ? <Text testID="qr-load-error" accessibilityRole="alert" style={[styles.body, { color: tokens.errorText }]}>{t('qr.loadError')}</Text> : <View style={styles.form}>
        <Pressable testID="qr-pick" accessibilityRole="button" accessibilityLabel={t(image ? 'qr.change' : 'qr.pick')} accessibilityState={{ busy: picking }} disabled={picking} onPress={() => { void pick(); }}
          style={({ pressed }) => [styles.imageCard, { backgroundColor: tokens.cardBackground, borderColor: imageError ? tokens.errorText : tokens.border }, pressed && styles.pressed]}>
          {image ? <Image testID="qr-preview" source={{ uri: image.uri }} resizeMode="contain" accessibilityLabel={t('qr.imageA11y')} style={fitInside(image, PREVIEW_BOX)} />
            : <View style={[styles.iconCircle, { backgroundColor: tokens.cardElevated }]}><Ionicons name="qr-code-outline" size={30} color={tokens.pageAccent} /></View>}
          <Text style={[styles.pickLabel, { color: tokens.pageAccent }]}>{t(finding ? 'qr.finding' : image ? 'qr.change' : 'qr.pick')}</Text>
          <Text testID="qr-image-hint" style={[styles.label, styles.centre, { color: tokens.cardMutedText }]}>{t(image ? imageHint : 'qr.pickHint')}</Text>
        </Pressable>
        {imageError && <Text accessibilityRole="alert" style={[styles.label, { color: tokens.errorText }]}>{t(imageError)}</Text>}
        <FormField label={t('qr.name')} value={name} onChangeText={(text) => { setName(text); setNameError(null); }} placeholder={t('qr.namePlaceholder')} autoCapitalize="words" error={nameError ? t(nameError) : undefined} />
        {saveError && !confirming && <Text accessibilityRole="alert" style={[styles.label, { color: tokens.errorText }]}>{t('qr.saveError')}</Text>}
        <PrimaryButton onPress={() => { void save(); }} loading={saving} disabled={finding}>{t('qr.save')}</PrimaryButton>
        {saved && <AppButton testID="qr-remove" variant="danger" label={t('qr.remove')} onPress={() => { setSaveError(false); setConfirming(true); }} />}
        <View style={styles.privacy}><Ionicons name="lock-closed-outline" size={14} color={tokens.mutedText} /><Text style={[styles.label, styles.fill, { color: tokens.mutedText }]}>{t('qr.private')}</Text></View>
      </View>}
    </Screen>
    <ConfirmDialog testID="qr-remove-dialog" visible={confirming} busy={saving} destructive error={saveError ? t('qr.saveError') : null}
      title={t('qr.removeTitle')} body={t('qr.removeBody')} confirmLabel={t('qr.remove')} cancelLabel={t('split.cancel')}
      onConfirm={() => { void remove(); }} onCancel={() => { if (!saving) setConfirming(false); }} />
    <ConfirmDialog testID="qr-whole-dialog" visible={confirmingWhole} busy={saving}
      title={t('qr.wholeTitle')} body={t('qr.wholeBody')} confirmLabel={t('qr.wholeConfirm')} cancelLabel={t('split.cancel')}
      onConfirm={() => { void save(true); }} onCancel={() => { if (!saving) setConfirmingWhole(false); }} />
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3, marginBottom: spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space6 },
  body: { ...typography.body, lineHeight: 23 }, label: { ...typography.label, lineHeight: 19 }, centre: { textAlign: 'center' },
  form: { gap: spacing.space5 },
  imageCard: { alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space5 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  pickLabel: { ...typography.body, fontWeight: '700' },
  pressed: { opacity: 0.75 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
});
