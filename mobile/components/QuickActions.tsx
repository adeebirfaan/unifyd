import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { DEFAULT_QUICK_ACTIONS, MAX_QUICK_ACTIONS, QUICK_ACTION_IDS, toggleQuickAction } from '@/lib/quickActions';
import type { QuickActionId } from '@/lib/quickActions';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];
type QuickAction = { icon: IconName; title: TranslationKey; description: TranslationKey };

const ACTIONS: Record<QuickActionId, QuickAction> = {
  addExpense: { icon: 'create-outline', title: 'quick.addExpense', description: 'quick.addExpenseHint' },
  scanReceipt: { icon: 'camera-outline', title: 'quick.scanReceipt', description: 'quick.scanReceiptHint' },
  setBudget: { icon: 'pie-chart-outline', title: 'quick.setBudget', description: 'quick.setBudgetHint' },
  addTask: { icon: 'checkbox-outline', title: 'quick.addTask', description: 'quick.addTaskHint' },
  reminders: { icon: 'notifications-outline', title: 'quick.reminders', description: 'quick.remindersHint' },
  mySemester: { icon: 'book-outline', title: 'quick.mySemester', description: 'quick.mySemesterHint' },
  logMood: { icon: 'heart-outline', title: 'quick.logMood', description: 'quick.logMoodHint' },
};

const FAB_SIZE = 56;

/**
 * The round + at the right end of the tab bar. It stays above the quick-actions list, so its ×
 * closes the list in place; the + rotates into × while the list is open.
 */
export function QuickActionsButton({ open, progress, onPress }: { open: boolean; progress: Animated.Value; onPress: () => void }) {
  const { t } = useI18n();
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });
  return (
    <Pressable testID="quick-fab" accessibilityRole="button" accessibilityLabel={t(open ? 'quick.close' : 'quick.open')} accessibilityState={{ expanded: open }}
      onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Animated.View style={{ transform: [{ rotate }] }}><Ionicons name="add" size={26} color={colors.white} /></Animated.View>
    </Pressable>
  );
}

/**
 * Quick actions open as a labelled list stacked above the + (each row says what it does, so nothing
 * relies on an icon alone). "Edit shortcuts" turns the list into a panel for choosing 1 to 4 of them.
 * The tab bar stays visible below, so the × on the + closes either view.
 */
export function QuickActionsSheet({ open, progress, bottom, actions, onClose, onSelect, onSave }: {
  open: boolean; progress: Animated.Value; bottom: number; actions: readonly QuickActionId[];
  onClose: () => void; onSelect: (id: QuickActionId) => void; onSave: (ids: QuickActionId[]) => void;
}) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [draft, setDraft] = useState<QuickActionId[] | null>(null);
  const [notice, setNotice] = useState<'limit' | 'minimum' | null>(null);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  function toggle(id: QuickActionId) {
    if (!draft) return;
    const next = toggleQuickAction(draft, id);
    setNotice(next.length === draft.length ? (draft.includes(id) ? 'minimum' : 'limit') : null);
    setDraft(next);
  }

  return (
    <View pointerEvents={open ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim, opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('quick.close')} onPress={onClose} />
      </Animated.View>

      {!draft ? (
        <Animated.View testID="quick-actions-sheet" accessibilityLabel={t('quick.title')} style={[styles.menu, { bottom: bottom + spacing.space3, opacity: progress, transform: [{ translateY }] }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('quick.editShortcuts')} onPress={() => { setDraft([...actions]); setNotice(null); }}
            style={({ pressed }) => [styles.editChip, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
            <Ionicons name="options-outline" size={18} color={tokens.brandCyan} />
            <Text style={[styles.editChipLabel, { color: tokens.cardText }]}>{t('quick.editShortcuts')}</Text>
          </Pressable>
          {actions.map((id) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(ACTIONS[id].title)} accessibilityHint={t(ACTIONS[id].description)}
              onPress={() => onSelect(id)}
              style={({ pressed }) => [styles.menuRow, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }, pressed && styles.pressed]}>
              <Text style={[styles.menuLabel, { color: tokens.cardText }]}>{t(ACTIONS[id].title)}</Text>
              <View style={[styles.menuIcon, { backgroundColor: tokens.cardElevated }]}><Ionicons name={ACTIONS[id].icon} size={19} color={tokens.brandCyan} /></View>
            </Pressable>
          ))}
        </Animated.View>
      ) : (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { bottom }]}>
          <Animated.View testID="quick-actions-sheet" style={[styles.sheet, { backgroundColor: tokens.cardBackground, borderColor: tokens.border, opacity: progress, transform: [{ translateY }] }]}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            <View style={styles.header}>
              <Text style={[styles.title, { color: tokens.cardText }]}>{t('quick.editTitle')}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('quick.done')} onPress={() => { onSave(draft); setDraft(null); setNotice(null); }} style={styles.textButton}>
                <Text style={[styles.textButtonLabel, { color: tokens.brandCyan }]}>{t('quick.done')}</Text>
              </Pressable>
            </View>
            <Text style={[styles.hint, { color: tokens.cardMutedText }]}>{t('quick.editHint', { max: MAX_QUICK_ACTIONS })}</Text>
            <Text style={[styles.count, { color: tokens.cardText }]}>{t('quick.selectedCount', { count: draft.length, max: MAX_QUICK_ACTIONS })}</Text>
            {notice && <Text style={[styles.notice, { color: tokens.cardWarningText }]} accessibilityRole="alert">{t(notice === 'limit' ? 'quick.limit' : 'quick.minimum')}</Text>}
            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {QUICK_ACTION_IDS.map((id) => {
                const checked = draft.includes(id);
                return (
                  <Pressable key={id} accessibilityRole="checkbox" accessibilityLabel={t(ACTIONS[id].title)} accessibilityState={{ checked }} aria-checked={checked}
                    onPress={() => toggle(id)}
                    style={({ pressed }) => [styles.row, { backgroundColor: tokens.cardElevated, borderColor: checked ? tokens.brandCyan : tokens.border }, pressed && styles.pressed]}>
                    <Ionicons name={ACTIONS[id].icon} size={22} color={tokens.brandCyan} />
                    <View style={styles.rowCopy}>
                      <Text style={[styles.rowTitle, { color: tokens.cardText }]}>{t(ACTIONS[id].title)}</Text>
                      <Text style={[styles.rowHint, { color: tokens.cardMutedText }]}>{t(ACTIONS[id].description)}</Text>
                    </View>
                    <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? tokens.brandCyan : tokens.cardMutedText} />
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={() => { setDraft([...DEFAULT_QUICK_ACTIONS]); setNotice(null); }} style={styles.textButton}>
              <Text style={[styles.textButtonLabel, { color: tokens.cardMutedText }]}>{t('quick.reset')}</Text>
            </Pressable>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    width: FAB_SIZE, height: FAB_SIZE, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandBlue,
    shadowColor: colors.brandBlue, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  pressed: { opacity: 0.85 },
  // The list sits above the +, right-aligned with it, so the thumb that opened it reaches every row.
  menu: { position: 'absolute', right: spacing.space4, alignItems: 'flex-end', gap: spacing.space2, maxWidth: '86%' },
  menuRow: { minHeight: 48, borderRadius: radius.radiusFull, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingLeft: spacing.space4, paddingRight: spacing.space2 },
  menuLabel: { ...typography.body, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  menuIcon: { width: 32, height: 32, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  editChip: { minHeight: 44, borderRadius: radius.radiusFull, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, paddingHorizontal: spacing.space3 },
  editChipLabel: { ...typography.label },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', maxWidth: 568, maxHeight: '92%', alignSelf: 'center',
    borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, borderBottomWidth: 0,
    paddingHorizontal: spacing.space5, paddingTop: spacing.space3, paddingBottom: spacing.space4, gap: spacing.space4,
  },
  handle: { width: 40, height: 4, borderRadius: radius.radiusFull, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3 },
  title: { ...typography.sectionTitle, flex: 1 },
  textButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  textButtonLabel: { ...typography.body, fontWeight: '700' },
  hint: { ...typography.label, lineHeight: 18, marginTop: -spacing.space2 },
  count: { ...typography.label, fontWeight: '700' },
  notice: { ...typography.label, lineHeight: 18 },
  list: { flexGrow: 0 },
  listContent: { gap: spacing.space2 },
  row: { minHeight: 60, borderRadius: radius.radiusMd, borderWidth: 1, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { ...typography.body, fontWeight: '700' },
  rowHint: { ...typography.label, lineHeight: 17 },
});
