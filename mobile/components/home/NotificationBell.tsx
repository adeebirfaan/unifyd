import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/providers/LanguageProvider';

// A bright red that reads on the blue band; the button's label also says "new items", so colour is not the only cue.
const DOT = '#F04438';

/** The bell at the right of Home's band (2026-12-06): opens the notifications inbox; a red dot means unseen items. */
export function NotificationBell({ unseen, onPress }: { unseen: number; onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable testID="home-notifications" accessibilityRole="button" accessibilityLabel={t(unseen > 0 ? 'notifications.openNew' : 'notifications.open')}
      onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Ionicons name="notifications-outline" size={22} color={colors.white} />
      {unseen > 0 && <View testID="home-notifications-dot" pointerEvents="none" style={styles.dot} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: radius.radiusFull, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  pressed: { opacity: 0.8 },
  dot: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: DOT, borderWidth: 2, borderColor: colors.brandBlue },
});
