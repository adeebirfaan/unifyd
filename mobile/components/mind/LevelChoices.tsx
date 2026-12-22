import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/AppText';

import { MOOD_BUTTONS, STRESS_BUTTONS, STRESS_TEXT, STRESS_TEXT_ON_DARK } from '@/components/mind/levelIcons';
import { colors, spacing, typography } from '@/constants/theme';
import type { CheckInLevel } from '@/lib/moodEntries';
import { useAppearance } from '@/providers/AppearanceProvider';

type Choice = { value: CheckInLevel; label: string; icon: keyof typeof Ionicons.glyphMap };

// One compact row of five coloured icons (2026-12-22, owner: too long and bland). The label line carries the words:
// "Very low → Very good" until something is chosen, so "left = less, right = more" is clear before the first tap
// (mood and stress run the same way, which puts a good day at opposite ends), then the chosen word. The chosen circle
// takes its full colour, a ring and a tick; the rest stay a pale tint (ten strong circles were too loud), so colour is never the only sign. Every icon keeps its accessible name.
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
  const palette = tone === 'stress' ? STRESS_BUTTONS : MOOD_BUTTONS;
  return <View testID={testID} style={styles.group}>
    <View style={styles.header}>
      <Text style={[styles.label, { color: tokens.cardText }]}>{label}</Text>
      {chosen ? <Text testID={testID ? `${testID}-chosen` : undefined} style={[styles.chosen, { color: tone === 'stress' ? (dark ? STRESS_TEXT_ON_DARK : STRESS_TEXT) : tokens.pageAccent }]}>{chosen.label}</Text>
        : <View style={styles.ends} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={[styles.end, { color: tokens.cardMutedText }]}>{choices[0]?.label}</Text>
          <Ionicons name="arrow-forward" size={12} color={tokens.cardMutedText} />
          <Text style={[styles.end, { color: tokens.cardMutedText }]}>{choices[choices.length - 1]?.label}</Text>
        </View>}
    </View>
    <View style={styles.choices}>{choices.map((choice) => {
      const active = choice.value === selected;
      const fill = palette.fills[choice.value - 1];
      const ink = palette.inks[choice.value - 1];
      return <Pressable
        key={choice.value}
        accessibilityRole="radio"
        accessibilityLabel={`${label}: ${choice.label}`}
        accessibilityState={{ checked: active, disabled }}
        aria-checked={active}
        disabled={disabled}
        onPress={() => onSelect(choice.value)}
        style={[styles.choice, { backgroundColor: active || dark ? fill : `${fill}59`, borderColor: active ? ink : 'transparent' }, disabled && styles.disabled]}
      >
        <Ionicons name={choice.icon} size={28} color={ink} />
        {active && <View style={[styles.tick, { backgroundColor: ink, borderColor: tokens.cardBackground }]}><Ionicons name="checkmark" size={11} color={colors.white} /></View>}
      </Pressable>;
    })}</View>
    {error && <Text style={[styles.error, { color: tokens.cardErrorText }]} accessibilityRole="alert">{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.space2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.space3 },
  label: { ...typography.body, fontWeight: '600' },
  chosen: { ...typography.label, fontWeight: '700' },
  choices: { flexDirection: 'row', justifyContent: 'space-between' },
  ends: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  end: { fontSize: 12, lineHeight: 16 },
  choice: { width: 50, height: 50, borderWidth: 2.5, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.label },
  disabled: { opacity: 0.65 },
});
