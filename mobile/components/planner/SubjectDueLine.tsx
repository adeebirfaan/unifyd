import { StyleSheet, View } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/AppText';

import { spacing } from '@/constants/theme';

/**
 * "Subject · Overdue by 2 days" on one line (2026-12-25). A long subject is shortened; the due text is kept whole,
 * because it is the part that matters. Used by the task rows, the Studies card and Home's cards.
 */
export function SubjectDueLine({ subject, due, style, dueStyle }: { subject: string | null | undefined; due: string; style: StyleProp<TextStyle>; dueStyle?: StyleProp<TextStyle> }) {
  return <View style={styles.line}>
    {subject ? <><Text numberOfLines={1} style={[style, styles.subject]}>{subject}</Text><Text style={style}>·</Text></> : null}
    <Text numberOfLines={1} style={[style, dueStyle, styles.due]}>{due}</Text>
  </View>;
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.space1 },
  subject: { flexShrink: 1, minWidth: 0 },
  // The limit only matters with very large phone text.
  due: { flexShrink: 0, maxWidth: '85%' },
});
