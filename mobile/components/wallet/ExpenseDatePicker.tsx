import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { spacing, radius, typography } from '@/constants/theme';
import { isValidISODate, localDateISO } from '@/lib/expenseForm';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * `variant="row"` is the compact grouped-card row (label left, date and calendar icon right); the accessible name is unchanged.
 * Row extras: `placeholder` replaces the label when no date is chosen, `accessory` sits after the label (the receipt
 * Review "Check" marker), and `a11ySuffix` is added to the accessible name.
 */
export function ExpenseDatePicker({ value, onChange, error, label, pickerTitle, variant = 'field', placeholder, accessory, a11ySuffix }: {
  value: string; onChange: (date: string) => void; error?: string; label?: string; pickerTitle?: string; variant?: 'field' | 'row' | 'chip';
  placeholder?: string; accessory?: ReactNode; a11ySuffix?: string;
}) {
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const initial = isValidISODate(value) ? new Date(`${value}T12:00:00`) : new Date();
  const [visible, setVisible] = useState(false);
  const [month, setMonth] = useState(new Date(initial.getFullYear(), initial.getMonth(), 1));
  const locale = language === 'ms' ? 'ms-MY' : 'en-MY';
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
  const selectedLabel = isValidISODate(value)
    ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(initial)
    : (placeholder ?? label ?? t('expense.date'));
  const leading = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: leading + days }, (_, index) => index < leading ? null : index - leading + 1);

  function choose(day: number) {
    onChange(localDateISO(new Date(month.getFullYear(), month.getMonth(), day)));
    setVisible(false);
  }

  return <View style={variant === 'row' ? styles.rowField : variant === 'chip' ? styles.chipField : styles.field}>
    {/* chip: a compact pill for forms that keep secondary details in one row (split bills, 2026-12-06). */}
    {variant === 'chip' ? <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? t('expense.date')}: ${selectedLabel}`} onPress={() => setVisible(true)}
      style={({ pressed }) => [styles.chip, { backgroundColor: tokens.cardElevated, borderColor: error ? tokens.cardErrorText : tokens.border }, pressed && styles.chipPressed]}>
      <Ionicons name="calendar-outline" size={16} color={tokens.brandCyan} />
      <Text style={[styles.chipText, { color: tokens.cardText }]} numberOfLines={1}>{selectedLabel}</Text>
    </Pressable> : variant === 'row' ? <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? t('expense.date')}: ${selectedLabel}${a11ySuffix ? `, ${a11ySuffix}` : ''}`} onPress={() => setVisible(true)} style={styles.row}>
      <View style={styles.rowLabelWrap}><Text style={[styles.rowLabel, { color: tokens.cardText }]}>{label ?? t('expense.date')}</Text>{accessory}</View>
      <Text style={[styles.rowValue, { color: error ? tokens.cardErrorText : tokens.cardMutedText }]} numberOfLines={1}>{selectedLabel}</Text>
      <Ionicons name="calendar-outline" size={18} color={tokens.brandCyan} />
    </Pressable> : <>
      <Text style={[styles.label, { color: tokens.cardText }]}>{label ?? t('expense.date')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? t('expense.date')}: ${selectedLabel}`} onPress={() => setVisible(true)} style={[styles.control, { backgroundColor: tokens.cardElevated, borderColor: error ? tokens.cardErrorText : tokens.border }]}>
        <Text style={[styles.controlText, { color: tokens.cardText }]}>{selectedLabel}</Text>
        <Ionicons name="calendar-outline" size={21} color={tokens.brandCyan} />
      </Pressable>
    </>}
    {error && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{error}</Text>}
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <View style={styles.modalRoot}>
        <Pressable style={[styles.scrim, { backgroundColor: tokens.modalScrim }]} onPress={() => setVisible(false)} accessibilityLabel={t('expense.closeDate')} />
        <View style={[styles.calendar, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>
          <View style={styles.header}>
            <Text style={[styles.heading, { color: tokens.cardText }]}>{pickerTitle ?? t('expense.datePickerTitle')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('expense.closeDate')} onPress={() => setVisible(false)} style={styles.iconButton}><Ionicons name="close" size={22} color={tokens.cardText} /></Pressable>
          </View>
          <View style={styles.monthRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('expense.previousMonth')} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={styles.iconButton}><Ionicons name="chevron-back" size={22} color={tokens.cardText} /></Pressable>
            <Text style={[styles.month, { color: tokens.cardText }]}>{monthLabel}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('expense.nextMonth')} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={styles.iconButton}><Ionicons name="chevron-forward" size={22} color={tokens.cardText} /></Pressable>
          </View>
          <View style={styles.days}>{t('expense.weekdays').split(',').map((day, index) => <Text key={index} style={[styles.weekday, { color: tokens.cardMutedText }]}>{day}</Text>)}</View>
          <View style={styles.days}>{cells.map((day, index) => {
            const iso = day ? localDateISO(new Date(month.getFullYear(), month.getMonth(), day)) : '';
            const selected = iso === value;
            return day ? <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(new Date(month.getFullYear(), month.getMonth(), day))} onPress={() => choose(day)} style={[styles.day, selected && { backgroundColor: tokens.brandBlue }]}><Text style={[styles.dayText, { color: tokens.cardText }]}>{day}</Text></Pressable> : <View key={index} style={styles.day} />;
          })}</View>
          <Pressable accessibilityRole="button" onPress={() => { onChange(localDateISO()); setVisible(false); }} style={styles.today}><Text style={[styles.todayText, { color: tokens.brandCyan }]}>{t('expense.today')}</Text></Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: spacing.space2 }, label: { ...typography.label },
  control: { minHeight: 54, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space4, flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  controlText: { ...typography.body, flex: 1 }, error: { ...typography.label },
  chipField: { flexShrink: 1 },
  chip: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.space1, borderWidth: 1, borderRadius: radius.radiusFull, paddingHorizontal: spacing.space3 },
  chipText: { ...typography.label, fontWeight: '600', flexShrink: 1 }, chipPressed: { opacity: 0.7 },
  rowField: { gap: spacing.space1 }, row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  rowLabelWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.space2 }, rowLabel: { ...typography.body, flexShrink: 1 }, rowValue: { ...typography.body, flexShrink: 0, maxWidth: '58%', textAlign: 'right' },
  modalRoot: { flex: 1, justifyContent: 'center', padding: spacing.space4 }, scrim: { ...StyleSheet.absoluteFill },
  calendar: { width: '100%', maxWidth: 400, alignSelf: 'center', borderWidth: 1, borderRadius: radius.radiusLg, padding: spacing.space4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, heading: { ...typography.sectionTitle, flex: 1 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: spacing.space4 }, month: { ...typography.body, fontWeight: '700' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap' }, weekday: { width: '14.2857%', textAlign: 'center', ...typography.label, paddingBottom: spacing.space2 },
  day: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.radiusFull }, dayText: { ...typography.body },
  today: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: spacing.space3 }, todayText: { ...typography.body, fontWeight: '600' },
});
