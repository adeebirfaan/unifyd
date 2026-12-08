import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { STRESS_SHADES, STRESS_SHADES_ON_DARK, STRESS_TEXT, STRESS_TEXT_ON_DARK } from '@/components/mind/levelIcons';
import { radius, spacing, typography } from '@/constants/theme';
import type { CheckInLevel } from '@/lib/moodEntries';
import { useAppearance } from '@/providers/AppearanceProvider';

type Choice = { value: CheckInLevel; label: string; icon: keyof typeof Ionicons.glyphMap };

// One compact row of five icons (Mind revamp, 2026-11-15). The chosen word is shown beside the label, and the two
// end words sit under the row (2026-12-09), so "left = less, right = more" is clear on both rows: mood and stress
// run the same way, which puts a good day at opposite ends (owner discussion: mis-taps). Stress takes its amber
// shade for the chosen level so it never looks like a second mood row. Every icon keeps its accessible name.
export function LevelChoices({ label, choices, selected, onSelect, error, disabled = false, tone = 'mood', testID }: {
  label: string;
  choices: Choice[];
  selected: CheckInLevel | null;
  onSelect: (value: CheckInLevel) => void;
  error?: string;
  disabled?: boolean;
  tone?: 'mood' | 'stress';
  testID?: string;
}) {
  const { mode, tokens } = useAppearance();
  const dark = mode === 'dark';
  const chosen = choices.find((choice) => choice.value === selected);
  const accent = (value: CheckInLevel) => (tone === 'stress' ? (dark ? STRESS_SHADES_ON_DARK : STRESS_SHADES)[value - 1] : tokens.brandCyan);
  return <View testID={testID} style={styles.group}>
    <View style={styles.header}>
      <Text style={[styles.label, { color: tokens.cardText }]}>{label}</Text>
      {chosen && <Text testID={testID ? `${testID}-chosen` : undefined} style={[styles.chosen, { color: tone === 'stress' ? (dark ? STRESS_TEXT_ON_DARK : STRESS_TEXT) : tokens.pageAccent }]}>{chosen.label}</Text>}
    </View>
    <View style={styles.choices}>{choices.map((choice) => {
      const active = choice.value === selected;
      const colour = active ? accent(choice.value) : undefined;
      return <Pressable
        key={choice.value}
        accessibilityRole="radio"
        accessibilityLabel={`${label}: ${choice.label}`}
        accessibilityState={{ checked: active, disabled }}
        aria-checked={active}
        disabled={disabled}
        onPress={() => onSelect(choice.value)}
        style={[styles.choice, { backgroundColor: tokens.cardElevated, borderColor: colour ?? tokens.border }, disabled && styles.disabled]}
      >
        <Ionicons name={choice.icon} size={26} color={colour ?? tokens.cardMutedText} />
      </Pressable>;
    })}</View>
    <View style={styles.ends} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={[styles.end, { color: tokens.cardMutedText }]}>{choices[0]?.label}</Text>
      <Text style={[styles.end, { color: tokens.cardMutedText }]}>{choices[choices.length - 1]?.label}</Text>
    </View>
    {error && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.space3 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.space3 },
  label: { ...typography.body, fontWeight: '600' },
  chosen: { ...typography.label, fontWeight: '700' },
  choices: { flexDirection: 'row', gap: spacing.space2 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -spacing.space2 },
  end: { fontSize: 12, lineHeight: 16 },
  choice: { flex: 1, minHeight: 56, borderWidth: 1.5, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.label },
  disabled: { opacity: 0.65 },
});
