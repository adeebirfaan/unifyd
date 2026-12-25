import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { areaLabel, dialNumber, isRoughArea, mapUrl, telUrl, whatsAppUrl } from '@/lib/trustedContacts';
import type { TrustedContact } from '@/lib/trustedContacts';
import { readTrustedContacts } from '@/lib/trustedContactsStorage';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

const ACCENT = profileAccents.programme;

type Place = { status: 'off' | 'finding' | 'slow' | 'failed' } | { status: 'denied'; canAsk: boolean }
  | { status: 'found'; url: string; area: string | null; rough: boolean; time: string };
type Problem = 'whatsApp' | 'sms' | 'noSms' | 'call';
/** After this long the row says it is still looking; after the second it stops, so a weak signal never holds the message up. */
const SLOW_MS = 10_000;
const GIVE_UP_MS = 30_000;
/** Below this height the sheet tightens up, so the message stays in view (small phones such as 320 x 568). */
const SHORT_SCREEN = 640;
const OFF: Place = { status: 'off' };

/**
 * "I need help" (Get help, 2026-12-24, lecturer feedback): one blue button that opens a sheet with a ready message to one of
 * "My people". WhatsApp and SMS open with the message filled in and the student presses Send there; Call opens the dialler.
 * Unifyd sends nothing itself, and names and numbers never go to our server. The app cannot tell who uses WhatsApp, so SMS is always
 * offered. The location switch starts off on every opening: turning it on asks the phone's permission, takes one reading and adds a
 * Google Maps link to this message. The reading is only held while the sheet is open; it is never stored or sent to our server. Calm by design: brand blue, no alarm colours.
 */
export function NeedHelp() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  // null when the phone could not read the list (never shown as an empty list).
  const [contacts, setContacts] = useState<TrustedContact[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const busy = useRef(false);
  const [place, setPlace] = useState<Place>(OFF);
  // Turning the switch off, closing or reopening drops a reading that is still on its way.
  const reading = useRef(0);
  const settingsReturn = useRef<{ remove: () => void } | null>(null);
  const adding = useRef(false);
  const clearPlace = useCallback(() => { ++reading.current; settingsReturn.current?.remove(); settingsReturn.current = null; setPlace(OFF); }, []);
  useEffect(() => () => { settingsReturn.current?.remove(); }, []);
  const close = useCallback(() => { setVisible(false); clearPlace(); }, [clearPlace]);
  const { opening, offset, reduceMotion, headerHandlers, listHandlers, onListScroll } = useSheetDrag(visible, close);

  // Read on every opening, so people just added, edited or removed are right.
  const show = useCallback((list: TrustedContact[] | null) => {
    setContacts(list);
    setSelectedId(list?.[0]?.id ?? null);
    setProblem(null);
    clearPlace();
    setVisible(true);
  }, [clearPlace]);
  const open = async () => show(await readTrustedContacts(userId));

  // Back from "Add someone" with a person saved: carry on where the student left off. The short wait lets the page change finish first.
  useFocusEffect(useCallback(() => {
    if (!adding.current) return;
    adding.current = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    readTrustedContacts(userId).then((list) => { if (live && list?.length) timer = setTimeout(() => show(list), 350); });
    return () => { live = false; clearTimeout(timer); };
  }, [userId, show]));

  const person = contacts?.find((contact) => contact.id === selectedId);
  const greeting = person ? t('needHelp.message', { name: person.name }) : '';
  const here = place.status !== 'found' ? null : place.area ? t('needHelp.hereArea', { area: place.area, time: place.time }) : t('needHelp.here', { time: place.time });
  const message = place.status === 'found' ? `${greeting}\n${here}\n${place.url}` : greeting;
  const placeHint = place.status === 'found' ? (place.area ? t(place.rough ? 'needHelp.locationRough' : 'needHelp.locationFoundArea', { area: place.area }) : t('needHelp.locationFound'))
    : t(place.status === 'finding' ? 'needHelp.locationFinding' : place.status === 'slow' ? 'needHelp.locationSlow' : place.status === 'denied' ? 'needHelp.locationDenied' : place.status === 'failed' ? 'needHelp.locationFailed' : 'needHelp.locationOff');

  async function findPlace() {
    const current = ++reading.current;
    const finish = (next: Place) => { if (current === reading.current) setPlace(next); };
    const timers: ReturnType<typeof setTimeout>[] = [];
    setPlace({ status: 'finding' });
    try {
      const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
      if (!granted) { finish({ status: 'denied', canAsk: canAskAgain }); return; }
      if (current !== reading.current) return;
      timers.push(setTimeout(() => finish({ status: 'slow' }), SLOW_MS),
        setTimeout(() => { if (current === reading.current) { ++reading.current; setPlace({ status: 'failed' }); } }, GIVE_UP_MS));
      const { coords, timestamp } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const time = new Intl.DateTimeFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
      finish({ status: 'found', url: mapUrl(coords.latitude, coords.longitude), area: areaLabel(coords.accuracy), rough: isRoughArea(coords.accuracy), time });
    } catch { finish({ status: 'failed' }); } finally { timers.forEach(clearTimeout); }
  }

  // After a refusal the phone may not ask again (an iPhone never does), so this opens Settings and looks again on return.
  function turnOnLocation() {
    if (place.status !== 'denied' || place.canAsk) { void findPlace(); return; }
    settingsReturn.current?.remove();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      subscription.remove();
      settingsReturn.current = null;
      void findPlace();
    });
    settingsReturn.current = subscription;
    Linking.openSettings().catch(() => { subscription.remove(); settingsReturn.current = null; });
  }

  function openLink(url: string, app: 'whatsApp' | 'call') {
    setProblem(null);
    Linking.openURL(url).catch(() => setProblem(app));
  }

  async function openSms(contact: TrustedContact) {
    // The phone allows one SMS window at a time, so a quick second tap is ignored.
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    const current = reading.current;
    try {
      const available = await SMS.isAvailableAsync();
      // Location switched off, or the sheet closed, during that check: this message is out of date, so it is not opened.
      if (current !== reading.current) return;
      if (available) await SMS.sendSMSAsync([dialNumber(contact.phone)], message);
      else setProblem('noSms');
    } catch { setProblem('sms'); } finally { busy.current = false; }
  }

  const single = contacts?.length === 1;
  const short = height < SHORT_SCREEN;
  const footer = <Text style={[styles.note, { color: tokens.cardMutedText }]}>{t('needHelp.footer')}</Text>;
  return <>
    <Pressable testID="need-help" accessibilityRole="button" accessibilityLabel={`${t('needHelp.title')}. ${t('needHelp.hint')}`} onPress={() => { void open(); }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Ionicons name="hand-left-outline" size={26} color={colors.white} />
      <View style={styles.flex}>
        <Text style={styles.buttonTitle}>{t('needHelp.title')}</Text>
        <Text style={styles.buttonHint}>{t('needHelp.hint')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.white} />
    </Pressable>

    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={close}>
      <View style={styles.root}>
        <Pressable accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} onPress={close} />
        <Animated.View key={opening} testID="need-help-sheet" accessibilityViewIsModal aria-modal
          style={[styles.sheet, { maxHeight: height - insets.top - spacing.space6, backgroundColor: tokens.cardBackground, borderColor: tokens.border, transform: [{ translateY: offset }] }]}>
          <View {...headerHandlers} style={styles.top}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            <View style={styles.headerRow}>
              <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t('needHelp.title')}</Text>
              <Pressable testID="need-help-close" accessibilityRole="button" accessibilityLabel={t('needHelp.close')} onPress={close}
                style={({ pressed }) => [styles.close, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
                <Ionicons name="close" size={22} color={tokens.cardText} />
              </Pressable>
            </View>
          </View>
          <View {...listHandlers} style={styles.shrink}>
            <ScrollView style={styles.scroll} scrollEventThrottle={16} onScroll={onListScroll}
              contentContainerStyle={[styles.content, short && styles.contentShort, { paddingBottom: person ? spacing.space2 : Math.max(insets.bottom, spacing.space4) + spacing.space2 }]}>
              {!contacts ? <Text testID="need-help-load-error" accessibilityRole="alert" style={[styles.body, { color: tokens.cardErrorText }]}>{t('people.loadError')}</Text>
                : !person ? <>
                  <Text testID="need-help-empty" style={[styles.body, { color: tokens.cardText }]}>{t('needHelp.empty')}</Text>
                  <AppButton testID="need-help-add" icon="person-add-outline" label={t('people.add')} onPress={() => { adding.current = true; close(); router.push('/trusted-contact'); }} />
                </> : <>
                  <View style={styles.group}>
                    <Text style={[styles.label, { color: tokens.cardText }]}>{t('needHelp.who')}</Text>
                    <View role="radiogroup" accessibilityLabel={t('needHelp.who')} style={styles.people}>
                      {contacts.map((contact, index) => {
                        const selected = contact.id === person.id;
                        const relation = t(`people.relation.${contact.relation}`);
                        return <Pressable key={contact.id} testID={`need-help-person-${index}`} accessibilityRole="radio" aria-checked={selected} accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${contact.name}, ${relation}`} onPress={() => { setSelectedId(contact.id); setProblem(null); }}
                          style={({ pressed }) => [styles.person, single && styles.personRow, short && styles.personShort, { backgroundColor: selected ? `${tokens.brandBlue}14` : 'transparent', borderColor: selected ? tokens.brandBlue : tokens.border }, pressed && styles.pressed]}>
                          <View style={[styles.initial, short && styles.initialShort, { backgroundColor: `${ACCENT}1A` }]}>
                            <Text style={[styles.initialText, { color: ACCENT }]}>{contact.name.charAt(0).toUpperCase()}</Text>
                            {selected && <View style={[styles.tick, { backgroundColor: tokens.brandBlue, borderColor: tokens.cardBackground }]}><Ionicons name="checkmark" size={12} color={colors.white} /></View>}
                          </View>
                          <View style={[styles.who, single && styles.whoRow]}>
                            <Text numberOfLines={1} style={[styles.name, { color: tokens.cardText }]}>{contact.name}</Text>
                            <Text numberOfLines={single ? 1 : 2} style={[styles.meta, !single && styles.centred, { color: tokens.cardMutedText }]}>{relation}</Text>
                          </View>
                        </Pressable>;
                      })}
                    </View>
                  </View>
                  <View style={[styles.place, short && styles.placeShort, { borderColor: tokens.border }]}>
                    {!short && <View style={[styles.tile, { backgroundColor: `${tokens.brandBlue}1A` }]}><Ionicons name={place.status === 'found' ? 'location' : 'location-outline'} size={19} color={tokens.brandBlue} /></View>}
                    <View style={styles.flex}>
                      <Text style={[styles.name, { color: tokens.cardText }]}>{t(place.status === 'denied' ? 'needHelp.locationIsOff' : 'needHelp.location')}</Text>
                      <Text testID="need-help-location-status" accessibilityLiveRegion="polite" style={[styles.meta, { color: tokens.cardMutedText }]}>{placeHint}</Text>
                    </View>
                    {place.status === 'denied' ? <Pressable testID="need-help-location-on" accessibilityRole="button" accessibilityLabel={t('needHelp.locationTurnOnA11y')} onPress={turnOnLocation}
                      style={({ pressed }) => [styles.turnOn, pressed && styles.pressed]}><Text style={[styles.name, { color: tokens.pageAccent }]}>{t('needHelp.locationTurnOn')}</Text></Pressable>
                      : <Switch testID="need-help-location" accessibilityLabel={t('needHelp.location')} value={place.status === 'finding' || place.status === 'slow' || place.status === 'found'}
                      onValueChange={(on) => { if (on) void findPlace(); else clearPlace(); }}
                      trackColor={{ false: tokens.cardElevated, true: tokens.brandBlue }} thumbColor={colors.white} ios_backgroundColor={tokens.cardElevated} />}
                  </View>
                  <View style={styles.group}>
                    <Text style={[styles.label, { color: tokens.cardText }]}>{t('needHelp.preview')}</Text>
                    <View style={[styles.message, { backgroundColor: tokens.cardElevated }]}>
                      <Text testID="need-help-message" style={[styles.body, { color: tokens.cardText }]}>{here ? `${greeting}\n${here}` : greeting}</Text>
                      {/* The full link is long and unreadable, so the preview shortens it. */}
                      {here && <Text testID="need-help-link" numberOfLines={1} style={[styles.body, { color: tokens.pageAccent }]}>google.com/maps/…</Text>}
                    </View>
                  </View>
                  {short && footer}
                </>}
            </ScrollView>
          </View>
          {/* Outside the scroll, so the ways to reach someone are always on screen, also on a small phone. */}
          {person && <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, spacing.space4) }]}>
            <AppButton testID="need-help-whatsapp" icon="logo-whatsapp" label={t('needHelp.whatsApp')} onPress={() => openLink(whatsAppUrl(person, message), 'whatsApp')} />
            <View style={styles.pair}>
              <AppButton testID="need-help-sms" variant="secondary" icon="chatbubble-outline" label={t('needHelp.sms')} style={styles.half} onPress={() => { void openSms(person); }} />
              <AppButton testID="need-help-call" variant="secondary" icon="call-outline" label={t('needHelp.call')} accessibilityLabel={t('people.callA11y', { name: person.name, relation: t(`people.relation.${person.relation}`) })} style={styles.half} onPress={() => openLink(telUrl(person), 'call')} />
            </View>
            {problem && <Text testID="need-help-problem" accessibilityRole="alert" style={[styles.note, { color: tokens.cardErrorText }]}>{t(`needHelp.problem.${problem}`)}</Text>}
            {!short && footer}
          </View>}
        </Animated.View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  button: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, backgroundColor: colors.brandBlue, borderRadius: radius.radiusLg, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, marginBottom: spacing.space3 },
  buttonTitle: { ...typography.body, fontWeight: '700', color: colors.white }, buttonHint: { ...typography.label, lineHeight: 18, color: colors.white },
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 568, alignSelf: 'center', flexShrink: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  top: { paddingHorizontal: spacing.space5, paddingTop: spacing.space3, paddingBottom: spacing.space3, gap: spacing.space3 },
  handle: { width: 40, height: 4, borderRadius: radius.radiusFull, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  title: { ...typography.sectionTitle, flex: 1 },
  close: { width: 44, height: 44, borderRadius: radius.radiusFull, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  shrink: { flexShrink: 1 }, scroll: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.space5, gap: spacing.space5 },
  contentShort: { gap: spacing.space3 },
  group: { gap: spacing.space2 }, label: { ...typography.label, fontWeight: '700' },
  people: { flexDirection: 'row', gap: spacing.space2 },
  person: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space1, paddingVertical: spacing.space3 },
  personShort: { gap: spacing.space1, paddingVertical: spacing.space2 },
  personRow: { flexDirection: 'row', gap: spacing.space3, paddingHorizontal: spacing.space4 },
  initial: { width: 44, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  initialShort: { width: 32, height: 32 },
  initialText: { ...typography.body, fontWeight: '700' },
  tick: { position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: radius.radiusFull, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  who: { alignSelf: 'stretch', alignItems: 'center' }, whoRow: { flex: 1, minWidth: 0, alignSelf: 'center', alignItems: 'flex-start' },
  name: { ...typography.body, fontWeight: '600' }, meta: { ...typography.label }, centred: { textAlign: 'center' },
  message: { borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  body: { ...typography.body, lineHeight: 23 },
  place: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, paddingVertical: spacing.space3 },
  placeShort: { paddingVertical: spacing.space2 },
  turnOn: { minHeight: 44, justifyContent: 'center', paddingLeft: spacing.space2 },
  tile: { width: 36, height: 36, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.space3, paddingHorizontal: spacing.space5, paddingTop: spacing.space3 }, pair: { flexDirection: 'row', gap: spacing.space3 }, half: { flex: 1, paddingHorizontal: spacing.space3 },
  note: { ...typography.label, lineHeight: 18, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
