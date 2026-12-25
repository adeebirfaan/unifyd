import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/AppText';
import { radius, spacing, typography } from '@/constants/theme';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { useAppearance } from '@/providers/AppearanceProvider';

/** The bottom sheet of the Rewards page (ShadePicker pattern): drag, the backdrop or the cross closes it. */
export function RewardSheet({ visible, title, closeLabel, onClose, testID, children }: {
  visible: boolean; title: string; closeLabel: string; onClose: () => void; testID: string; children: ReactNode;
}) {
  const { tokens } = useAppearance();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { opening, offset, reduceMotion, headerHandlers, listHandlers, onListScroll } = useSheetDrag(visible, onClose);
  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
    <View style={styles.root}>
      <Pressable accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: tokens.modalScrim }]} onPress={onClose} />
      <Animated.View key={opening} testID={testID} accessibilityViewIsModal aria-modal
        style={[styles.sheet, { maxHeight: height - insets.top - spacing.space6, backgroundColor: tokens.cardBackground, borderColor: tokens.border, transform: [{ translateY: offset }] }]}>
        <View {...headerHandlers} style={styles.top}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          <View style={styles.headerRow}>
            <Text accessibilityRole="header" style={[styles.title, { color: tokens.cardText }]}>{title}</Text>
            <Pressable testID={`${testID}-close`} accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose}
              style={({ pressed }) => [styles.close, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={tokens.cardText} />
            </Pressable>
          </View>
        </View>
        <View {...listHandlers} style={styles.shrink}>
          <ScrollView style={styles.scroll} scrollEventThrottle={16} onScroll={onListScroll}
            contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, spacing.space4) + spacing.space2 }]}>{children}</ScrollView>
        </View>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 568, alignSelf: 'center', flexShrink: 1, borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  top: { paddingHorizontal: spacing.space5, paddingVertical: spacing.space3, gap: spacing.space3 },
  handle: { width: 40, height: 4, borderRadius: radius.radiusFull, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  title: { ...typography.sectionTitle, flex: 1 },
  close: { width: 44, height: 44, borderRadius: radius.radiusFull, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  shrink: { flexShrink: 1 }, scroll: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.space5, gap: spacing.space4 },
  pressed: { opacity: 0.75 },
});
