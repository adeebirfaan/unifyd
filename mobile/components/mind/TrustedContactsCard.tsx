import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';
import { HelpRow, HelpSection, HelpSeparator } from '@/components/mind/HelpSection';

import { profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { MAX_TRUSTED_CONTACTS, smsUrl, telUrl } from '@/lib/trustedContacts';
import type { TrustedContact } from '@/lib/trustedContacts';
import { readTrustedContacts } from '@/lib/trustedContactsStorage';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const ACCENT = profileAccents.programme;

/**
 * "My people" (Wellbeing, 2026-12-22): up to three trusted contacts, saved on this phone only. Shown only at the top of
 * Get help (taken off the Wellbeing page the same day to keep it clean), as a HelpSection that starts folded: the privacy line under the
 * heading, one slim row per person (name and relation; tap to edit or see the number, round Call and Message buttons), and an Add row while there is room.
 * Call and Message only open the phone's dialler or SMS app; Unifyd never contacts anyone itself. Calm by design: no alarm colours.
 */
export function TrustedContactsCard({ onLinkError }: { onLinkError?: () => void }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  // null while loading; 'error' when the phone could not read the list (never shown as an empty list).
  const [contacts, setContacts] = useState<TrustedContact[] | 'error' | null>(null);
  const request = useRef(0);

  // Reloaded on every visit, so a change in the editor shows as soon as the student comes back.
  useFocusEffect(useCallback(() => {
    const current = ++request.current;
    readTrustedContacts(userId).then((list) => { if (current === request.current) setContacts(list ?? 'error'); });
    return () => { ++request.current; };
  }, [userId]));

  // Get help shows the alert when the dialler or SMS app cannot open.
  const open = (url: string) => { Linking.openURL(url).catch(() => onLinkError?.()); };
  const relation = (contact: TrustedContact) => t(`people.relation.${contact.relation}`);
  const add = () => router.push('/trusted-contact');
  if (!contacts) return null;
  const section = (children: ReactNode, alwaysOpen = false) => <HelpSection testID="people-card" alwaysOpen={alwaysOpen} icon="people-outline" accent={ACCENT} title={t('people.title')} hint={t('people.private')}>{children}</HelpSection>;
  if (contacts === 'error') return section(<Text testID="people-load-error" accessibilityRole="alert" style={[styles.message, { color: tokens.errorText }]}>{t('people.loadError')}</Text>, true);

  // One slim row per person: tap the name to edit; round Call and Message buttons on the right.
  const round = (pressed: boolean) => [styles.round, { backgroundColor: `${ACCENT}1A` }, pressed && styles.pressed];
  return section(<>
    {contacts.map((contact, index) => <View key={contact.id} testID="people-contact" style={styles.person}>
      {index > 0 && <HelpSeparator />}
      <Pressable testID={`people-edit-${index}`} accessibilityRole="button" accessibilityLabel={t('people.editA11y', { name: contact.name })}
        onPress={() => router.push({ pathname: '/trusted-contact', params: { id: contact.id } })} style={({ pressed }) => [styles.who, pressed && styles.pressed]}>
        <View style={[styles.initial, { backgroundColor: `${ACCENT}1A` }]}><Text style={[styles.initialText, { color: ACCENT }]}>{contact.name.charAt(0).toUpperCase()}</Text></View>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[styles.name, { color: tokens.cardText }]}>{contact.name}</Text>
          <Text numberOfLines={1} style={[styles.meta, { color: tokens.cardMutedText }]}>{relation(contact)}</Text>
        </View>
      </Pressable>
      <Pressable testID={`people-call-${index}`} accessibilityRole="button" accessibilityLabel={t('people.callA11y', { name: contact.name, relation: relation(contact) })}
        onPress={() => open(telUrl(contact))} style={({ pressed }) => round(pressed)}>
        <Ionicons name="call" size={20} color={ACCENT} />
      </Pressable>
      <Pressable testID={`people-message-${index}`} accessibilityRole="button" accessibilityLabel={t('people.messageA11y', { name: contact.name, relation: relation(contact) })}
        onPress={() => open(smsUrl(contact))} style={({ pressed }) => round(pressed)}>
        <Ionicons name="chatbubble" size={19} color={ACCENT} />
      </Pressable>
    </View>)}
    {contacts.length < MAX_TRUSTED_CONTACTS
      ? <HelpRow testID="people-add" role="button" first={!contacts.length} accent={ACCENT} icon="add-circle-outline" label={t('people.add')} accessibilityLabel={t('people.add')} onPress={add} />
      : <View style={styles.full}><HelpSeparator /><Text testID="people-full" style={[styles.meta, { color: tokens.cardMutedText }]}>{t('people.full')}</Text></View>}
  </>);
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  person: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space2 },
  who: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  initial: { width: 40, height: 40, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  initialText: { ...typography.body, fontWeight: '700' },
  name: { ...typography.body, fontWeight: '600' }, meta: { ...typography.label },
  round: { width: 44, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  full: { minHeight: 48, justifyContent: 'center' },
  message: { ...typography.label, lineHeight: 18, paddingVertical: spacing.space4 },
  pressed: { opacity: 0.7 },
});
