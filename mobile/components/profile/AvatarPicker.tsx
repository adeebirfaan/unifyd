import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { Avatar } from '@/components/Avatar';
import { AVATARS } from '@/constants/avatars';
import type { AvatarId } from '@/constants/avatars';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

/**
 * Grid of the 12 curated local avatars. The selection is shown by a tick badge,
 * a thicker ring, and a bold name, not by colour alone. `variant="strip"`: one swipeable row of round avatars for
 * the blue Edit profile card (white ring and tick on the chosen one; names stay in the accessible labels).
 */
export function AvatarPicker({ value, onChange, error, variant = 'grid' }: { value: AvatarId; onChange: (id: AvatarId) => void; error?: string; variant?: 'grid' | 'strip' }) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  if (variant === 'strip') return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stripScroll} contentContainerStyle={styles.strip} accessibilityRole="radiogroup" testID="avatar-picker">
        {AVATARS.map(({ id, labelKey }) => {
          const selected = value === id;
          return (
            <Pressable key={id} onPress={() => onChange(id)} accessibilityRole="radio"
              accessibilityLabel={t('avatar.select', { name: t(labelKey) })} accessibilityState={{ checked: selected }} aria-checked={selected}
              style={({ pressed }) => [styles.stripChoice, selected && styles.stripSelected, pressed && styles.pressed]}>
              <Avatar id={id} size={52} />
              {selected && <View style={styles.stripCheck}><Ionicons name="checkmark" size={12} color={tokens.brandCyan} /></View>}
            </Pressable>
          );
        })}
      </ScrollView>
      {error && <Text style={[styles.error, styles.stripError]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
  return (
    <View style={styles.section}>
      <Text style={[styles.title, { color: tokens.screenText }]}>{t('avatar.title')}</Text>
      <Text style={[styles.hint, { color: tokens.mutedText }]}>{t('avatar.hint')}</Text>
      <View style={styles.grid} accessibilityRole="radiogroup" testID="avatar-picker">
        {AVATARS.map(({ id, labelKey }) => {
          const selected = value === id;
          return (
            <Pressable key={id} onPress={() => onChange(id)} accessibilityRole="radio"
              accessibilityLabel={t('avatar.select', { name: t(labelKey) })} accessibilityState={{ checked: selected }} aria-checked={selected}
              style={({ pressed }) => [styles.choice, { backgroundColor: selected ? tokens.cardElevated : tokens.cardBackground, borderColor: selected ? tokens.brandCyan : tokens.border }, selected && styles.selected, pressed && styles.pressed]}>
              <Avatar id={id} size={60} />
              <Text style={[styles.name, { color: selected ? tokens.cardText : tokens.cardMutedText }, selected && styles.nameSelected]} numberOfLines={2}>{t(labelKey)}</Text>
              {selected && <View style={[styles.check, { backgroundColor: tokens.brandCyan }]}><Ionicons name="checkmark" size={13} color={tokens.actionInk} /></View>}
            </Pressable>
          );
        })}
      </View>
      {error && <Text style={[styles.error, { color: tokens.errorText }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.space2 },
  title: { ...typography.sectionTitle },
  hint: { ...typography.body },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space3, marginTop: spacing.space2 },
  choice: { flexBasis: '30%', flexGrow: 1, minHeight: 112, alignItems: 'center', justifyContent: 'center', gap: spacing.space2, padding: spacing.space2, borderRadius: radius.radiusMd, borderWidth: 1 },
  selected: { borderWidth: 2.5 },
  pressed: { opacity: 0.85 },
  name: { ...typography.label, textAlign: 'center', lineHeight: 16 },
  nameSelected: { fontWeight: '700' },
  check: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.label },
  stripScroll: { marginHorizontal: -spacing.space4 },
  strip: { gap: spacing.space3, paddingHorizontal: spacing.space4, paddingVertical: spacing.space1 },
  stripChoice: { width: 62, height: 62, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.16)' },
  stripSelected: { borderColor: colors.white, backgroundColor: 'rgba(255,255,255,0.32)' },
  stripCheck: { position: 'absolute', top: -2, right: -2, width: 20, height: 20, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  stripError: { color: colors.white, fontWeight: '700', marginTop: spacing.space2 },
});
