import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import type { ComponentProps } from 'react';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Text } from '@/components/AppText';
import { PoofMascot } from '@/components/mascot/PoofMascot';
import { TaskPageHeader } from '@/components/planner/TaskPage';
import { RewardSheet } from '@/components/rewards/RewardSheet';
import { Screen } from '@/components/Screen';
import type { TranslationKey } from '@/constants/i18n';
import { colors, profileAccents, radius, spacing, typography } from '@/constants/theme';
import { useFocusEffect } from '@/hooks/useFocusEffect';
import { nextGoal, REWARD_GOALS, setVoucherUsed, unlockVouchers } from '@/lib/rewards';
import type { RewardGoal, Voucher } from '@/lib/rewards';
import { readVouchers, writeVouchers } from '@/lib/rewardsStorage';
import { loadActiveDays } from '@/lib/streakData';
import { currentStreak, longestStreak } from '@/lib/streaks';
import { useAuth } from '@/providers/AuthProvider';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type LoadState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; vouchers: readonly Voucher[]; streak: number };

const LOOK: Record<RewardGoal, { icon: IconName; accent: string }> = {
  3: { icon: 'cafe-outline', accent: profileAccents.tour },
  7: { icon: 'print-outline', accent: profileAccents.programme },
  14: { icon: 'restaurant-outline', accent: profileAccents.language },
  30: { icon: 'book-outline', accent: profileAccents.university },
  100: { icon: 'trophy-outline', accent: profileAccents.legal },
};
const PARTNER_POINTS: { icon: IconName; key: TranslationKey }[] = [
  { icon: 'pricetag-outline', key: 'rewards.partnerOffer' },
  { icon: 'people-outline', key: 'rewards.partnerReach' },
  { icon: 'lock-closed-outline', key: 'rewards.partnerPrivacy' },
];

/**
 * Poof Rewards (2026-12-24, lecturer feedback), opened from the streak screen: sample vouchers for streak goals, each with a
 * code, and one empty slot that shows where a partner could join. All of it is a demonstration and says so. Vouchers are
 * unlocked by the longest streak and kept on this phone, so a missed day never takes one away.
 */
export default function RewardsScreen() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // The sheets keep their last content while they slide away; `sheet` alone shows or hides them.
  const [sheet, setSheet] = useState<'voucher' | 'partner' | null>(null);
  const [goal, setGoal] = useState<RewardGoal>(REWARD_GOALS[0]);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const version = ++request.current;
    setState((current) => current.status === 'ready' ? current : { status: 'loading' });
    try {
      if (!userId) throw new Error('No session');
      const now = new Date();
      const [saved, days] = await Promise.all([readVouchers(userId), loadActiveDays(userId, now)]);
      if (version !== request.current) return;
      const vouchers = unlockVouchers(saved, longestStreak(days));
      if (vouchers !== saved) await writeVouchers(userId, vouchers);
      if (version === request.current) setState({ status: 'ready', vouchers, streak: currentStreak(days, now).days });
    } catch {
      if (version === request.current) setState({ status: 'error' });
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { ++request.current; };
  }, [load]));

  const close = useCallback(() => setSheet(null), []);
  const vouchers = state.status === 'ready' ? state.vouchers : [];
  const shown = vouchers.find((voucher) => voucher.goal === goal);

  function openVoucher(next: RewardGoal) {
    setGoal(next); setCopy('idle'); setSaveFailed(false); setSheet('voucher');
  }

  async function copyCode(code: string) {
    try { setCopy(await Clipboard.setStringAsync(code) ? 'copied' : 'failed'); } catch { setCopy('failed'); }
  }

  async function markUsed(voucher: Voucher) {
    if (!userId || state.status !== 'ready' || saving) return;
    const next = setVoucherUsed(state.vouchers, voucher.goal, !voucher.used);
    setSaving(true);
    setSaveFailed(false);
    try {
      await writeVouchers(userId, next);
      setState({ ...state, vouchers: next });
      if (!voucher.used) setSheet(null);
    } catch { setSaveFailed(true); } finally { setSaving(false); }
  }

  const title = (value: RewardGoal) => t(`rewards.voucher.${value}.title`);
  const shop = (value: RewardGoal) => t(`rewards.voucher.${value}.shop`);
  const daysLeft = (count: number) => t(count === 1 ? 'rewards.daysLeftOne' : 'rewards.daysLeftMany', { count });
  const card = [styles.card, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }];

  const body = () => {
    if (state.status !== 'ready') return null;
    const next = nextGoal(state.vouchers);
    const left = next === null ? 0 : Math.max(1, next - state.streak);
    return <>
      <View testID="rewards-hero" style={styles.hero}>
        <View style={styles.flex}>
          <Text style={styles.heroLabel}>{t(next === null ? 'rewards.allLabel' : 'rewards.nextLabel')}</Text>
          <Text style={styles.heroTitle}>{next === null ? t('rewards.allTitle') : title(next)}</Text>
          {next !== null && <>
            <View style={styles.track} importantForAccessibility="no"><View style={[styles.fill, { width: `${Math.min(100, (state.streak / next) * 100)}%` }]} /></View>
            <Text testID="rewards-progress" style={styles.heroMeta}>{`${t('rewards.progress', { days: state.streak, goal: next })} · ${daysLeft(left)}`}</Text>
          </>}
        </View>
        <PoofMascot variant="idle" size={64} interactive={false} testID="rewards-poof" />
      </View>

      <View testID="rewards-list" style={[card, styles.list]}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: tokens.cardText }]}>{t('rewards.listTitle')}</Text>
        {REWARD_GOALS.map((value, index) => {
          const voucher = state.vouchers.find((item) => item.goal === value);
          const status = !voucher ? 'locked' : voucher.used ? 'used' : 'ready';
          const statusText = status === 'locked' ? daysLeft(Math.max(1, value - state.streak)) : t(status === 'used' ? 'rewards.used' : 'rewards.ready');
          const look = LOOK[value];
          const accent = status === 'ready' ? look.accent : tokens.cardMutedText;
          const detail = `${shop(value)} · ${t('rewards.goalShort', { count: value })}`;
          return <Pressable key={value} testID={`reward-${value}`} disabled={!voucher} accessibilityRole="button" accessibilityState={{ disabled: !voucher }}
            accessibilityLabel={`${title(value)}. ${shop(value)}. ${t('rewards.goal', { count: value })}. ${statusText}`} onPress={() => openVoucher(value)}
            style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: tokens.border }, pressed && styles.pressed]}>
            <View style={[styles.tile, { backgroundColor: status === 'ready' ? `${look.accent}1A` : tokens.cardElevated }]}><Ionicons name={status === 'locked' ? 'lock-closed-outline' : look.icon} size={20} color={accent} /></View>
            <View style={styles.flex}>
              <Text style={[styles.name, { color: status === 'ready' ? tokens.cardText : tokens.cardMutedText }]}>{title(value)}</Text>
              <Text style={[styles.meta, { color: tokens.cardMutedText }]}>{detail}</Text>
            </View>
            {status === 'ready' ? <View style={[styles.chip, { backgroundColor: `${tokens.brandBlue}14` }]}><Text style={[styles.chipText, { color: tokens.pageAccent }]}>{statusText}</Text></View>
              : <Text style={[styles.meta, styles.state, { color: tokens.cardMutedText }]}>{statusText}</Text>}
          </Pressable>;
        })}
      </View>

      <Pressable testID="rewards-partner" accessibilityRole="button" accessibilityLabel={`${t('rewards.partnerTitle')}. ${t('rewards.partnerHint')}`} onPress={() => setSheet('partner')}
        style={({ pressed }) => [styles.slot, { borderColor: tokens.pageAccent }, pressed && styles.pressed]}>
        <View style={[styles.tile, { backgroundColor: `${tokens.brandBlue}1A` }]}><Ionicons name="add" size={22} color={tokens.pageAccent} /></View>
        <View style={styles.flex}>
          <Text style={[styles.name, { color: tokens.screenText }]}>{t('rewards.partnerTitle')}</Text>
          <Text style={[styles.meta, { color: tokens.mutedText }]}>{t('rewards.partnerHint')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={tokens.mutedText} />
      </Pressable>
      <Text testID="rewards-demo-note" style={[styles.note, { color: tokens.mutedText }]}>{t('rewards.demoNote')}</Text>
    </>;
  };

  return <Screen>
    <TaskPageHeader titleKey="rewards.title" />
    <View style={styles.page}>
      {state.status === 'loading' && <View style={card}><ActivityIndicator color={tokens.brandCyan} /><Text style={[styles.centred, { color: tokens.cardMutedText }]}>{t('rewards.loading')}</Text></View>}
      {state.status === 'error' && <View style={card}>
        <Text accessibilityRole="alert" style={[styles.centred, { color: tokens.cardText }]}>{t('rewards.loadError')}</Text>
        <AppButton label={t('streak.retry')} onPress={() => { void load(); }} />
      </View>}
      {body()}
    </View>

    <RewardSheet testID="reward-sheet" visible={sheet === 'voucher'} title={title(goal)} closeLabel={t('rewards.close')} onClose={close}>
      {shown && <>
        <Text style={[styles.text, { color: tokens.cardMutedText }]}>{`${shop(goal)} · ${t('rewards.goal', { count: goal })}`}</Text>
        <View style={[styles.codeBox, { borderColor: tokens.brandBlue, backgroundColor: `${tokens.brandBlue}0D` }]}>
          <Text style={[styles.meta, { color: tokens.cardMutedText }]}>{t(shown.used ? 'rewards.codeUsed' : 'rewards.code')}</Text>
          <Text testID="reward-code" selectable style={[styles.code, { color: shown.used ? tokens.cardMutedText : tokens.cardText }]}>{shown.code}</Text>
          <Text style={[styles.meta, styles.bold, { color: tokens.cardMutedText }]}>{t('rewards.demoLabel')}</Text>
        </View>
        {!shown.used && <AppButton testID="reward-copy" icon={copy === 'copied' ? 'checkmark' : 'copy-outline'} label={t(copy === 'copied' ? 'rewards.copied' : 'rewards.copy')} onPress={() => { void copyCode(shown.code); }} />}
        <AppButton testID="reward-used" variant="secondary" loading={saving} label={t(shown.used ? 'rewards.markUnused' : 'rewards.markUsed')} onPress={() => { void markUsed(shown); }} />
        {(copy === 'failed' || saveFailed) && <Text accessibilityRole="alert" style={[styles.centred, { color: tokens.cardErrorText }]}>{t(saveFailed ? 'rewards.saveError' : 'rewards.copyError')}</Text>}
      </>}
    </RewardSheet>

    <RewardSheet testID="partner-sheet" visible={sheet === 'partner'} title={t('rewards.partnerSheetTitle')} closeLabel={t('rewards.close')} onClose={close}>
      {PARTNER_POINTS.map((point) => <View key={point.key} style={styles.point}>
        <View style={[styles.tile, { backgroundColor: `${tokens.brandBlue}1A` }]}><Ionicons name={point.icon} size={20} color={tokens.pageAccent} /></View>
        <Text style={[styles.text, styles.flex, { color: tokens.cardText }]}>{t(point.key)}</Text>
      </View>)}
      <View style={[styles.closed, { backgroundColor: tokens.cardElevated }]}><Text style={[styles.text, { color: tokens.cardText }]}>{t('rewards.partnerClosed')}</Text></View>
    </RewardSheet>
  </Screen>;
}

const styles = StyleSheet.create({
  page: { gap: spacing.space4 },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: radius.radiusLg, borderWidth: 1, padding: spacing.space5, gap: spacing.space3 },
  list: { gap: 0, paddingBottom: spacing.space2 },
  sectionTitle: { ...typography.sectionTitle, marginBottom: spacing.space1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.space4, backgroundColor: colors.brandBlue, borderRadius: radius.radiusLg, padding: spacing.space5 },
  heroLabel: { ...typography.label, color: colors.white },
  heroTitle: { ...typography.sectionTitle, color: colors.white, marginTop: 2 },
  heroMeta: { ...typography.label, lineHeight: 18, color: colors.white },
  track: { height: 8, borderRadius: radius.radiusFull, backgroundColor: '#FFFFFF4D', overflow: 'hidden', marginTop: spacing.space3, marginBottom: spacing.space2 },
  fill: { height: '100%', borderRadius: radius.radiusFull, backgroundColor: colors.white },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingVertical: spacing.space3 },
  tile: { width: 40, height: 40, borderRadius: radius.radiusSm, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.body, fontWeight: '600' }, meta: { ...typography.label, lineHeight: 18 }, bold: { fontWeight: '700' },
  state: { maxWidth: 96, textAlign: 'right' },
  chip: { borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3, paddingVertical: spacing.space1 }, chipText: { ...typography.label, fontWeight: '700' },
  slot: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.radiusLg, paddingHorizontal: spacing.space5, paddingVertical: spacing.space3 },
  note: { ...typography.label, lineHeight: 18, textAlign: 'center' },
  centred: { ...typography.body, lineHeight: 22, textAlign: 'center' },
  text: { ...typography.body, lineHeight: 23 },
  codeBox: { alignItems: 'center', gap: spacing.space1, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.radiusMd, padding: spacing.space4 },
  code: { ...typography.screenTitle, letterSpacing: 1 },
  point: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  closed: { borderRadius: radius.radiusMd, padding: spacing.space4 },
  pressed: { opacity: 0.75 },
});
