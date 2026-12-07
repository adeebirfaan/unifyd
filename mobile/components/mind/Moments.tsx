import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { STREAK_CHIP_HEIGHT } from '@/components/home/StreakStrip';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { localDateKey } from '@/lib/wellbeing';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type Collection = { count: number; days: ReadonlySet<string> };
type MomentsState = { status: 'loading' | 'loadError' } | { status: 'ready' | 'saving' | 'saveError' | 'saved'; collection: Collection };
const QUOTES = [
  'wellbeing.moments.quoteOne',
  'wellbeing.moments.quoteTwo',
  'wellbeing.moments.quoteThree',
  'wellbeing.moments.quoteFour',
  'wellbeing.moments.quoteFive',
  'wellbeing.moments.quoteSix',
  'wellbeing.moments.quoteSeven',
] as const;
const DAY_MS = 86_400_000;

export function Moments({ userId }: { userId: string }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<MomentsState>({ status: 'loading' });
  const readVersion = useRef(0);
  const saving = useRef(false);
  const storageKey = `unifyd:wellbeing-moments:${userId}`;

  async function load() {
    const version = ++readVersion.current;
    setState({ status: 'loading' });
    try {
      const [raw, keys] = await Promise.all([AsyncStorage.getItem(storageKey), AsyncStorage.getAllKeys()]);
      const previousCount: unknown = raw === null ? 0 : JSON.parse(raw);
      if (typeof previousCount !== 'number' || !Number.isSafeInteger(previousCount) || previousCount < 0) throw new Error('Invalid moment count');
      const prefix = `${storageKey}:`;
      const days = new Set(keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)));
      if (version === readVersion.current) setState({ status: 'ready', collection: { count: previousCount + days.size, days } });
    } catch {
      if (version === readVersion.current) setState({ status: 'loadError' });
    }
  }

  function open() {
    void load();
    setVisible(true);
  }

  function close() {
    if (saving.current) return;
    ++readVersion.current;
    setVisible(false);
  }

  async function save() {
    // 'saved' is allowed so a sheet left open past midnight can still save the new day's heart.
    if (saving.current || !('collection' in state) || state.status === 'saving') return;
    const { collection } = state;
    const day = localDateKey(new Date());
    if (collection.days.has(day)) return;
    saving.current = true;
    setState({ status: 'saving', collection });
    try {
      // One key per local date makes repeat writes for the same day idempotent.
      await AsyncStorage.setItem(`${storageKey}:${day}`, '1');
      setState({ status: 'saved', collection: { count: collection.count + 1, days: new Set([...collection.days, day]) } });
    } catch {
      setState({ status: 'saveError', collection });
    } finally {
      saving.current = false;
    }
  }

  const collection = 'collection' in state ? state.collection : null;
  const count = collection?.count ?? null;
  const saved = state.status === 'saved';
  const today = localDateKey(new Date());
  const savedToday = collection?.days.has(today) ?? false;
  // Use the local calendar date so daylight-saving changes never skip a quote.
  const dayNumber = Date.parse(`${today}T00:00:00Z`) / DAY_MS;
  const quoteIndex = ((dayNumber % QUOTES.length) + QUOTES.length) % QUOTES.length;

  return <>
    <Pressable testID="band-moments-chip" accessibilityRole="button" accessibilityLabel={t('wellbeing.moments.title')}
      hitSlop={6} onPress={open} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
      <Ionicons name="heart" size={16} color="#FB5E5C" />
      <Text style={styles.chipLabel}>{t('wellbeing.moments.title')}</Text>
    </Pressable>

    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} onPress={close} />
        <View testID="moments-sheet" accessibilityViewIsModal style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, spacing.space4) + spacing.space2 }]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{t('wellbeing.moments.title')}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('wellbeing.moments.close')} disabled={state.status === 'saving'}
                onPress={close} style={styles.close}>
                <Ionicons name="close" size={22} color={tokens.cardMutedText} />
              </Pressable>
            </View>
            <Text testID="moments-quote" style={[styles.quote, { color: tokens.cardText }]}>{t(QUOTES[quoteIndex])}</Text>
            {count !== null && <View style={[styles.collection, { backgroundColor: tokens.cardElevated }]}>
              <View style={styles.hearts} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
                {Array.from({ length: Math.max(1, Math.min(count, 5)) }, (_, index) => (
                  <Ionicons key={index} name={count === 0 ? 'heart-outline' : 'heart'} size={20}
                    color={saved && index === Math.min(count, 5) - 1 ? tokens.pageAccent : tokens.cardMutedText} />
                ))}
              </View>
              <Text style={[styles.caption, { color: tokens.cardText }]}>{count === 0 ? t('wellbeing.moments.empty')
                : t(count === 1 ? 'wellbeing.moments.countOne' : 'wellbeing.moments.countMany', { count })}</Text>
            </View>}
            {state.status === 'loading' && <ActivityIndicator accessibilityLabel={t('wellbeing.moments.loading')} color={tokens.pageAccent} />}
            {state.status === 'loadError' && <>
              <Text accessibilityRole="alert" style={[styles.caption, { color: tokens.cardErrorText }]}>{t('wellbeing.moments.loadError')}</Text>
              <AppButton label={t('wellbeing.moments.retry')} compact onPress={() => { void load(); }} />
            </>}
            {state.status === 'saveError' && <Text accessibilityRole="alert" style={[styles.caption, { color: tokens.cardErrorText }]}>{t('wellbeing.moments.saveError')}</Text>}
            {saved && <Text accessibilityRole="alert" style={[styles.caption, { color: tokens.pageAccent }]}>{t('wellbeing.moments.saved')}</Text>}
            {!saved && savedToday && <Text style={[styles.caption, { color: tokens.cardMutedText }]}>{t('wellbeing.moments.savedToday')}</Text>}
            {count !== null && <AppButton compact icon={savedToday ? undefined : 'heart-outline'} loading={state.status === 'saving'}
              label={t(savedToday ? 'wellbeing.moments.done' : 'wellbeing.moments.save')} onPress={savedToday ? close : () => { void save(); }} />}
            <Text style={[styles.caption, { color: tokens.cardMutedText }]}>{t('wellbeing.moments.private')}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  chip: { height: STREAK_CHIP_HEIGHT, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space3, borderRadius: radius.radiusFull, backgroundColor: 'rgba(255,255,255,0.18)' },
  chipLabel: { ...typography.label, fontWeight: '700', color: colors.white },
  pressed: { opacity: 0.8 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 568, maxHeight: '90%', alignSelf: 'center', borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, borderBottomWidth: 0 },
  handle: { width: 40, height: 4, borderRadius: radius.radiusFull, marginTop: spacing.space3, alignSelf: 'center' },
  content: { paddingHorizontal: spacing.space5, paddingTop: spacing.space2, gap: spacing.space3 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.space3 },
  title: { ...typography.sectionTitle, flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  quote: { ...typography.body, fontWeight: '600', lineHeight: 25 },
  collection: { borderRadius: radius.radiusMd, padding: spacing.space4, gap: spacing.space2 },
  hearts: { flexDirection: 'row', gap: spacing.space2 },
  caption: { ...typography.label },
});
