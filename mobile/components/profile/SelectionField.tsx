import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type SelectionOption = { id: string; label: string };

/**
 * `variant="row"` is a compact settings-style row for grouped cards: the label on the left, the chosen value and
 * a chevron on the right. Its accessible name is the same as the default field's.
 */
export function SelectionField({ label, value, placeholder, options, onSelect, error, labelOnCard = false, variant = 'field', testID, searchable = false, displayValue }: {
  label: string;
  value: string | null;
  placeholder: string;
  options: readonly SelectionOption[];
  onSelect: (id: string) => void;
  error?: string;
  labelOnCard?: boolean;
  variant?: 'field' | 'row';
  testID?: string;
  /** A search box above long lists (the university list); it matches any part of a label. */
  searchable?: boolean;
  /** Shown instead of the chosen option's label, e.g. a typed university name under "Other". */
  displayValue?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const found = options.find((option) => option.id === value);
  const selected = found && displayValue ? { ...found, label: displayValue } : found;
  const needle = query.trim().toLowerCase();
  const shown = searchable && needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options;
  const close = () => { setVisible(false); setQuery(''); };

  return (
    <View style={variant === 'row' ? styles.rowField : styles.field}>
      {variant === 'row' ? <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`} onPress={() => setVisible(true)} style={styles.row}>
        <Text style={[styles.rowLabel, { color: tokens.cardText }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: error ? tokens.cardErrorText : tokens.cardMutedText }]} numberOfLines={1}>{selected?.label ?? placeholder}</Text>
        <Ionicons name="chevron-forward" size={18} color={tokens.cardMutedText} />
      </Pressable> : <>
        <Text style={[styles.label, { color: labelOnCard ? tokens.cardText : tokens.screenText }]}>{label}</Text>
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`} onPress={() => setVisible(true)} style={[styles.control, { backgroundColor: labelOnCard ? tokens.cardElevated : tokens.cardBackground, borderColor: tokens.border }, error && [styles.controlError, { borderColor: tokens.errorText }]]}>
          <Text style={[styles.value, { color: tokens.cardText }, !selected && [styles.placeholder, { color: tokens.subtleText }]]} numberOfLines={2}>{selected?.label ?? placeholder}</Text>
          <Ionicons name="chevron-down" size={20} color={tokens.cardMutedText} />
        </Pressable>
      </>}
      {error && <Text style={[styles.error, { color: labelOnCard ? tokens.cardErrorText : tokens.errorText }]}>{error}</Text>}
      <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.scrim} accessibilityLabel={t('common.closeChoices')} onPress={close} />
          <View style={[styles.sheet, { backgroundColor: tokens.cardBackground, paddingBottom: Math.max(insets.bottom, spacing.space4) }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.cardText }]}>{label}</Text>
              <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('common.closeChoices')} style={styles.close}>
                <Ionicons name="close" size={22} color={tokens.cardText} />
              </Pressable>
            </View>
            {searchable && <View style={[styles.search, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
              <Ionicons name="search" size={18} color={tokens.cardMutedText} />
              <TextInput testID={testID ? `${testID}-search` : undefined} value={query} onChangeText={setQuery} placeholder={t('common.searchChoices')} placeholderTextColor={tokens.subtleText}
                accessibilityLabel={t('common.searchChoices')} autoCorrect={false} style={[styles.searchInput, { color: tokens.cardText }]} />
            </View>}
            <ScrollView style={styles.options} keyboardShouldPersistTaps="handled">
              {shown.map((option) => (
                <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ selected: value === option.id }} onPress={() => { onSelect(option.id); close(); }} style={[styles.option, { borderBottomColor: tokens.border }, value === option.id && [styles.optionSelected, { backgroundColor: tokens.cardElevated }]]}>
                  <Text style={[styles.optionText, { color: tokens.cardText }, value === option.id && [styles.optionTextSelected, { color: tokens.brandCyan }]]}>{option.label}</Text>
                  {value === option.id && <Ionicons name="checkmark-circle" size={22} color={tokens.brandCyan} />}
                </Pressable>
              ))}
              {shown.length === 0 && <Text style={[styles.noMatch, { color: tokens.cardMutedText }]}>{t('common.noMatches')}</Text>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.space2 },
  label: { ...typography.label, color: colors.textPrimary },
  control: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space3, borderRadius: radius.radiusMd, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceElevated },
  controlError: { borderColor: colors.danger },
  rowField: { gap: spacing.space1 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  rowLabel: { ...typography.body, flex: 1 },
  rowValue: { ...typography.body, flexShrink: 0, maxWidth: '58%', textAlign: 'right' },
  value: { ...typography.body, color: colors.textPrimary, flex: 1, lineHeight: 22 },
  placeholder: { color: colors.textTertiary },
  error: { ...typography.label, color: colors.danger },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.7)' },
  sheet: { maxHeight: '78%', paddingHorizontal: spacing.space5, paddingTop: spacing.space4, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, backgroundColor: colors.surface },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.space3 },
  sheetTitle: { ...typography.sectionTitle, color: colors.textPrimary, flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  options: { flexGrow: 0 },
  search: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.space2, borderWidth: 1, borderRadius: radius.radiusMd, paddingHorizontal: spacing.space3, marginBottom: spacing.space2 },
  searchInput: { ...typography.body, flex: 1, minHeight: 46 },
  noMatch: { ...typography.body, padding: spacing.space3 },
  option: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.space3, padding: spacing.space3, borderBottomWidth: 1, borderBottomColor: colors.border, borderRadius: radius.radiusSm },
  optionSelected: { backgroundColor: colors.surfaceElevated },
  optionText: { ...typography.body, color: colors.textPrimary, flex: 1, lineHeight: 22 },
  optionTextSelected: { color: colors.brandCyan, fontWeight: '600' },
});
