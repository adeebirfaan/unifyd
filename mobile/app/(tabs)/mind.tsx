import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { BrandBand } from '@/components/BrandBand';

import { IconQuickActions } from '@/components/IconQuickActions';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { DeckSwipeHint } from '@/components/home/DeckSwipeHint';
import { InsightDeck } from '@/components/home/InsightDeck';
import { FinanceToast } from '@/components/finance/FinanceToast';
import type { ToastMessage } from '@/components/finance/FinanceToast';
import { AfterCheckInCard } from '@/components/mind/AfterCheckInCard';
import { HelpSection } from '@/components/mind/HelpSection';
import { LevelChoices } from '@/components/mind/LevelChoices';
import { Moments } from '@/components/mind/Moments';
import { PoofNudgeCard } from '@/components/mind/PoofNudgeCard';
import { MOOD_ICONS, STRESS_ICONS } from '@/components/mind/levelIcons';
import { DailyDeckCard, IdeasDeckCard, WeekDeckCard } from '@/components/mind/MindCards';
import type { TrendLoad } from '@/components/mind/MindCards';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { CARD_SHADES } from '@/lib/cardShades';
import { CHECK_IN_LEVELS, isCheckInLevel, moodLabelKey, stressLabelKey } from '@/lib/moodEntries';
import type { CheckInLevel } from '@/lib/moodEntries';
import { moodPeriodBounds, summarizeMoodTrend } from '@/lib/moodTrends';
import type { TrendEntry } from '@/lib/moodTrends';
import { supabase } from '@/lib/supabase';
import type { CheckInLevels } from '@/lib/wellbeing';
import { useScrollTopOnLeave } from '@/hooks/useScrollTopOnLeave';
import { useNudgeSnooze } from '@/hooks/useNudgeSnooze';
import { loadDashboardFacts } from '@/lib/dashboardData';
import type { DashboardFacts } from '@/lib/dashboardFacts';
import { localDateKey } from '@/lib/wellbeing';
import { nudgeFor } from '@/lib/wellbeingNudges';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type FormErrors = { mood?: string; stress?: string };
const TREND_PAGE_SIZE = 500;
const WEEK = 7;
/** Poof with a heart, the band's own artwork, small on the Check in heading (owner, 2026-12-22). */
const CHECK_IN_POOF = require('../../assets/mascots/poof/poof-wellbeing.png');

/**
 * Mind main page (2026-11-15 revamp; Wellbeing polish 2026-12-07): the band, the Mind deck (This week on the brand
 * gradient with the mood as a word, Each day on Navy, Ideas on Indigo; dots and a swipe hint), four icon shortcuts
 * (Get help, Breathe, Reflect, Journal; My people lives at the top of Get help, 2026-12-22), and the check-in
 * card, folded until tapped (owner, 2026-12-22; links that mean "check in" pass `checkIn` and open it). After a save the card shows "Checked in at …" with the
 * follow-up tips and Check in again, and a toast confirms. The private diary and the check-in history (edit, delete,
 * 30-day view) live on /journal, in its Journal and Check-ins tabs (2026-12-08).
 */
export default function MindScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const [mood, setMood] = useState<CheckInLevel | null>(null);
  const [stress, setStress] = useState<CheckInLevel | null>(null);
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const { checkIn } = useLocalSearchParams<{ checkIn?: string }>();
  const [seenCheckIn, setSeenCheckIn] = useState(checkIn);
  const [checkInOpen, setCheckInOpen] = useState(Boolean(checkIn));
  // Each link sends a new value, so the card opens again even if it was folded since the last one.
  if (checkIn !== seenCheckIn) { setSeenCheckIn(checkIn); if (checkIn) setCheckInOpen(true); }
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [saveError, setSaveError] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [saving, setSaving] = useState(false);
  const [afterCheckIn, setAfterCheckIn] = useState<{ levels: CheckInLevels; time: string } | null>(null);
  const [week, setWeek] = useState<TrendLoad>({ state: 'loading' });
  const [latest, setLatest] = useState<TrendEntry | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [facts, setFacts] = useState<DashboardFacts | null>(null);
  const [nudgeNotNow, snoozeNudge] = useNudgeSnooze(userId);
  const factsRequest = useRef(0);
  const request = useRef(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollTopOnLeave(scrollRef);

  // One query feeds the whole deck: this week plus the week before (for the comparison), newest first.
  const loadWeek = useCallback(async (pull = false) => {
    const current = ++request.current;
    if (pull) setRefreshing(true);
    else setWeek((previous) => previous.state === 'ready' ? previous : { state: 'loading' });
    if (!userId) { setWeek({ state: 'error' }); setRefreshing(false); return; }
    const now = new Date();
    const bounds = moodPeriodBounds(WEEK, now);
    try {
      const rows: TrendEntry[] = [];
      for (let offset = 0; ; offset += TREND_PAGE_SIZE) {
        const { data, error } = await supabase.from('mood_entries')
          .select('mood_level,stress_level,recorded_at')
          .eq('user_id', userId)
          .gte('recorded_at', bounds.previousStart.toISOString())
          .lt('recorded_at', bounds.endExclusive.toISOString())
          .order('recorded_at', { ascending: false })
          .order('id', { ascending: false })
          .range(offset, offset + TREND_PAGE_SIZE - 1);
        if (current !== request.current) return;
        if (error) throw error;
        const page = (data ?? []) as TrendEntry[];
        rows.push(...page);
        if (page.length < TREND_PAGE_SIZE) break;
      }
      setWeek({ state: 'ready', trend: summarizeMoodTrend(rows, WEEK, now) });
      // The ideas follow the newest check-in in this window, chosen by time rather than by row order.
      setLatest(rows.reduce<TrendEntry | null>((newest, row) => !newest || row.recorded_at > newest.recorded_at ? row : newest, null));
    } catch {
      if (current === request.current) setWeek({ state: 'error' });
    } finally {
      if (current === request.current) setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void loadWeek();
    return () => { ++request.current; };
  }, [loadWeek]));

  // Poof's heads-up reads Studies, Finance and Wellbeing facts; a failed read just shows no heads-up (2026-12-08).
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    const current = ++factsRequest.current;
    loadDashboardFacts(userId).then((loaded) => { if (current === factsRequest.current) setFacts(loaded); })
      .catch(() => { if (current === factsRequest.current) setFacts(null); });
    return () => { ++factsRequest.current; };
  }, [userId]));
  const nudge = facts && nudgeNotNow !== undefined && nudgeNotNow !== localDateKey(new Date()) ? nudgeFor(facts) : null;

  async function saveCheckIn() {
    if (saving) return;
    const errors: FormErrors = {
      mood: isCheckInLevel(mood) ? undefined : t('mind.moodRequired'),
      stress: isCheckInLevel(stress) ? undefined : t('mind.stressRequired'),
    };
    setFormErrors(errors);
    setSaveError(false);
    if (errors.mood || errors.stress) return;
    if (!userId) { setSaveError(true); return; }
    setSaving(true);
    try {
      const { data, error } = await supabase.from('mood_entries').insert({
        user_id: userId, mood_level: mood, stress_level: stress, note: note.trim() || null,
      }).select('id').single();
      if (error || !data) throw error ?? new Error('No check-in returned');
      const time = new Intl.DateTimeFormat(language === 'ms' ? 'ms-MY' : 'en-MY', { hour: 'numeric', minute: '2-digit' }).format(new Date());
      setAfterCheckIn({ levels: { mood_level: mood as CheckInLevel, stress_level: stress as CheckInLevel }, time });
      setMood(null); setStress(null); setNote(''); setNoteOpen(false); setFormErrors({});
      setToast({ id: Date.now(), text: t('mind.saved') });
      await loadWeek(true);
    } catch { setSaveError(true); }
    finally { setSaving(false); }
  }

  const moodChoices = CHECK_IN_LEVELS.map((value, index) => ({ value, label: t(moodLabelKey(value)), icon: MOOD_ICONS[index] }));
  const stressChoices = CHECK_IN_LEVELS.map((value, index) => ({ value, label: t(stressLabelKey(value)), icon: STRESS_ICONS[index] }));
  const retry = () => { void loadWeek(); };

  return (<View style={styles.root}>
    <ScrollView ref={scrollRef} style={{ backgroundColor: tokens.screenBackground }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void loadWeek(true); }} tintColor={tokens.brandCyan} colors={[tokens.brandBlue]} />}>
      {/* 1. Brand band with the page title (2026-12 colour revamp). */}
      <BrandBand poof="wellbeing">
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.white }]}>{t('tab.mind')}</Text>
        {userId && <Moments key={userId} userId={userId} />}
      </BrandBand>

      {/* Poof's heads-up: Studies, Finance and Wellbeing side by side; one at a time, hidden for the day after Not now. */}
      {nudge && <PoofNudgeCard testID="mind-nudge" nudge={nudge} onDismiss={snoozeNudge} />}

      {/* 2. Mind deck, as Wallet's and Studies' decks: This week on the brand gradient, then Each day and Ideas. */}
      {/* Wellbeing polish (2026-12-07): dots and an always-shown hint, back cards on blue shades, as Finance and Studies. */}
      <InsightDeck testID="mind-deck" indicator="dots"
        dotLabel={(item, position, total) => t('mind.deckDot', { name: item.name, position: position + 1, total })}
        cards={[
          { key: 'week', name: t('mind.cardWeek'), surface: 'hero', render: (front, goTo) => <WeekDeckCard load={week} onRetry={retry}
            hint={<DeckSwipeHint testID="mind-deck-hint" play={front} label={t('mind.deckHint', { names: `${t('mind.cardDaily')} · ${t('mind.forYou')}` })} onPress={() => goTo(1)} />} /> },
          { key: 'daily', name: t('mind.cardDaily'), surface: 'shade', shade: CARD_SHADES.navy, render: () => <DailyDeckCard load={week} onRetry={retry} /> },
          { key: 'ideas', name: t('mind.forYou'), surface: 'shade', shade: CARD_SHADES.indigo, render: () => <IdeasDeckCard latest={latest} onBreathe={() => router.push('/breathing')} /> },
        ]} />

      {/* 3. Icon shortcuts, each opening its own page. Get help is the filled one, so help is always easy to find (SRS-FR-1101). */}
      <View testID="mind-quick-actions" style={styles.shortcuts}><IconQuickActions testIDPrefix="mind" actions={[
        { key: 'get-help', icon: 'help-buoy-outline', label: t('wellbeing.tile.help'), a11y: t('wellbeing.getHelp'), onPress: () => router.push('/get-help'), primary: true },
        { key: 'breathing', icon: 'leaf-outline', label: t('wellbeing.tile.breathe'), a11y: t('wellbeing.breathe.title'), onPress: () => router.push('/breathing') },
        { key: 'reflect', icon: 'chatbubbles-outline', label: t('wellbeing.tile.reflect'), a11y: t('wellbeing.reflect.title'), onPress: () => router.push('/how-have-you-been') },
        { key: 'journal', icon: 'book-outline', label: t('wellbeing.tile.journal'), a11y: t('journal.title'), onPress: () => router.push('/journal') },
      ]} /></View>

      {/* 4. The check-in, on its own for fast access (SRS-FR-601 to 604). */}
      <HelpSection testID="mind-checkin" art={CHECK_IN_POOF} title={t('mind.checkInTitle')}
        hint={!checkInOpen && afterCheckIn ? t('mind.checkedInAt', { time: afterCheckIn.time }) : undefined}
        open={checkInOpen} onToggle={() => setCheckInOpen((value) => !value)}>
        <View style={styles.form}>
        {afterCheckIn
          ? <AfterCheckInCard levels={afterCheckIn.levels} time={afterCheckIn.time} onAgain={() => setAfterCheckIn(null)} onBreathe={() => router.push('/breathing')} />
          : <>
          <LevelChoices label={t('mind.mood')} choices={moodChoices} selected={mood} onSelect={(value) => { setMood(value); setFormErrors((current) => ({ ...current, mood: undefined })); }} error={formErrors.mood} disabled={saving} testID="mind-mood-choices" />
          <LevelChoices label={t('mind.stress')} choices={stressChoices} selected={stress} onSelect={(value) => { setStress(value); setFormErrors((current) => ({ ...current, stress: undefined })); }} error={formErrors.stress} disabled={saving} tone="stress" testID="mind-stress-choices" />
          {noteOpen || note
            ? <TextInput accessibilityLabel={t('mind.note')} value={note} onChangeText={setNote} placeholder={t('mind.notePlaceholder')} placeholderTextColor={tokens.cardMutedText} selectionColor={tokens.brandCyan} multiline textAlignVertical="top" editable={!saving} autoFocus={noteOpen && !note} style={[styles.noteInput, { backgroundColor: tokens.cardElevated, borderColor: tokens.border, color: tokens.cardText }]} />
            : null}
          <View style={styles.noteRow}>
            {!noteOpen && !note && <Pressable testID="mind-add-note" accessibilityRole="button" onPress={() => setNoteOpen(true)} disabled={saving} style={({ pressed }) => [styles.addNote, pressed && styles.pressed]}>
                <Ionicons name="add" size={18} color={tokens.brandCyan} /><Text style={[styles.addNoteText, { color: tokens.brandCyan }]}>{t('mind.addNote')}</Text>
              </Pressable>}
            <View style={styles.privacy}><Ionicons name="lock-closed-outline" size={14} color={tokens.cardMutedText} /><Text style={[styles.privacyText, { color: tokens.cardMutedText }]}>{t('mind.private')}</Text></View>
          </View>
          {saveError && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{t(userId ? 'mind.saveError' : 'mind.sessionError')}</Text>}
          <PrimaryButton onPress={() => { void saveCheckIn(); }} loading={saving}>{t(saving ? 'mind.saving' : 'mind.save')}</PrimaryButton>
          </>}
        </View>
      </HelpSection>
    </ScrollView>
    <FinanceToast testID="mind-toast" toast={toast} onDone={() => setToast(null)} />
  </View>);
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.space6, paddingBottom: 112, gap: spacing.space3, width: '100%', maxWidth: 568, alignSelf: 'center' },
  heading: { ...typography.screenTitle },
  // 44 pt to the card: it has no heading row, so this matches the open space above Studies' and Finance's headings (owner, 2026-12-22).
  shortcuts: { marginBottom: spacing.space8 },
  form: { paddingVertical: spacing.space4, gap: spacing.space4 },
  noteInput: { ...typography.body, minHeight: 88, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3 },
  // Add a note and the privacy line share one row; the tap area stays 44 pt without adding height around it.
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3, marginVertical: -spacing.space2 },
  addNote: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.space1 }, addNoteText: { ...typography.label, fontWeight: '700' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1, marginLeft: 'auto', paddingVertical: spacing.space2 }, privacyText: { ...typography.label },
  error: { ...typography.label }, pressed: { opacity: 0.7 },
});
