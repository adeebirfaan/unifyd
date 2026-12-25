import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';

import { FormField } from '@/components/auth/FormField';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { ConfirmDialog } from '@/components/finance/ConfirmDialog';
import { Screen } from '@/components/Screen';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { CONTACT_RELATIONS, MAX_TRUSTED_CONTACTS, hasContactErrors, removeContact, upsertContact, validateContact } from '@/lib/trustedContacts';
import type { ContactErrors, ContactRelation, TrustedContact } from '@/lib/trustedContacts';
import { readTrustedContacts, writeTrustedContacts } from '@/lib/trustedContactsStorage';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const ERROR_KEYS = {
  name: { required: 'people.nameRequired', tooLong: 'people.nameTooLong' },
  relation: { required: 'people.relationRequired' },
  phone: { required: 'people.phoneRequired', invalid: 'people.phoneInvalid' },
} as const;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Add one of "My people", or edit/remove one when `id` is given (2026-12-22). Saved on this phone only (AsyncStorage per user).
 * An unknown `id` (removed on another visit) opens an empty Add form.
 */
export default function TrustedContactScreen() {
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [list, setList] = useState<TrustedContact[] | null>(null);
  const [editing, setEditing] = useState<TrustedContact | null>(null);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<ContactRelation | null>(null);
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<ContactErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let live = true;
    readTrustedContacts(userId).then((loaded) => {
      if (!live) return;
      // A failed read keeps the form closed, so saving can never replace a list we could not see.
      if (!loaded) { setLoadError(true); return; }
      setLoadError(false);
      const found = typeof idParam === 'string' ? loaded.find((contact) => contact.id === idParam) ?? null : null;
      setList(loaded);
      setEditing(found);
      if (found) { setName(found.name); setRelation(found.relation); setPhone(found.phone); }
    });
    return () => { live = false; };
  }, [userId, idParam]);

  async function persist(next: TrustedContact[]) {
    setSaving(true);
    setSaveError(false);
    const ok = await writeTrustedContacts(userId, next);
    setSaving(false);
    if (ok) router.back(); else setSaveError(true);
  }

  function save() {
    if (!list || saving) return;
    const input = { name, relation, phone };
    const found = validateContact(input);
    setErrors(found);
    if (hasContactErrors(found)) return;
    const next = upsertContact(list, input, editing?.id ?? null, newId);
    if (!next) { setSaveError(true); return; }
    void persist(next);
  }

  const error = <K extends keyof ContactErrors>(field: K) => {
    const code = errors[field];
    return code ? t((ERROR_KEYS[field] as Record<string, Parameters<typeof t>[0]>)[code]) : undefined;
  };
  const full = !editing && list !== null && list.length >= MAX_TRUSTED_CONTACTS;

  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <Screen>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={tokens.screenText} />
      </Pressable>
      <Text accessibilityRole="header" style={[styles.title, { color: tokens.screenText }]}>{t(editing ? 'people.editTitle' : 'people.addTitle')}</Text>
      {loadError ? <Text testID="contact-load-error" accessibilityRole="alert" style={[styles.body, { color: tokens.errorText }]}>{t('people.loadError')}</Text>
        : !list ? <ActivityIndicator color={tokens.brandCyan} /> : full ? <Text testID="contact-full" style={[styles.body, { color: tokens.mutedText }]}>{t('people.full')}</Text> : <View style={styles.form}>
        <FormField label={t('people.name')} value={name} onChangeText={(text) => { setName(text); setErrors((current) => ({ ...current, name: undefined })); }}
          placeholder={t('people.namePlaceholder')} autoCapitalize="words" error={error('name')} />
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.screenText }]}>{t('people.relationLabel')}</Text>
          <View role="radiogroup" accessibilityLabel={t('people.relationLabel')} style={styles.chips}>
            {CONTACT_RELATIONS.map((id) => {
              const selected = relation === id;
              return <Pressable key={id} testID={`contact-relation-${id}`} accessibilityRole="radio" aria-checked={selected} accessibilityLabel={t(`people.relation.${id}`)}
                onPress={() => { setRelation(id); setErrors((current) => ({ ...current, relation: undefined })); }}
                style={({ pressed }) => [styles.chip, { backgroundColor: selected ? tokens.brandBlue : tokens.cardBackground, borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
                <Text style={[styles.chipText, { color: selected ? colors.white : tokens.cardText }]}>{t(`people.relation.${id}`)}</Text>
              </Pressable>;
            })}
          </View>
          {errors.relation && <Text style={[styles.label, { color: tokens.errorText }]}>{error('relation')}</Text>}
        </View>
        <FormField label={t('people.phone')} value={phone} onChangeText={(text) => { setPhone(text); setErrors((current) => ({ ...current, phone: undefined })); }}
          placeholder={t('people.phonePlaceholder')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" error={error('phone')} />
        {saveError && <Text accessibilityRole="alert" style={[styles.label, { color: tokens.errorText }]}>{t('people.saveError')}</Text>}
        <PrimaryButton onPress={save} loading={saving}>{t('people.save')}</PrimaryButton>
        {editing && <AppButton testID="contact-remove" variant="danger" label={t('people.remove')} onPress={() => setConfirming(true)} />}
        <View style={styles.privacy}><Ionicons name="lock-closed-outline" size={14} color={tokens.mutedText} /><Text style={[styles.label, styles.flex, { color: tokens.mutedText }]}>{t('people.private')}</Text></View>
      </View>}
    </Screen>
    <ConfirmDialog testID="contact-remove-dialog" visible={confirming} busy={saving} destructive error={saveError ? t('people.saveError') : null}
      title={t('people.removeTitle', { name: editing?.name ?? '' })} body={t('people.removeBody')} confirmLabel={t('people.remove')} cancelLabel={t('people.cancel')}
      onConfirm={() => { if (list && editing) void persist(removeContact(list, editing.id)); }} onCancel={() => { if (!saving) setConfirming(false); }} />
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, flex: { flex: 1 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -spacing.space3, marginBottom: spacing.space3 },
  title: { ...typography.screenTitle, marginBottom: spacing.space6 },
  body: { ...typography.body, lineHeight: 23 },
  form: { gap: spacing.space5 },
  field: { gap: spacing.space2 },
  label: { ...typography.label },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space4 },
  chipText: { ...typography.body, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
});
