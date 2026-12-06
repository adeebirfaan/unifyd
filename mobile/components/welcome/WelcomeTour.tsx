import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/AppText';
import { DeckScene, MeetPoofScene, MoneyScene, PrivacyScene, StudiesScene, WellbeingScene } from '@/components/welcome/WelcomeScenes';
import type { SceneProps } from '@/components/welcome/WelcomeScenes';
import type { TranslationKey } from '@/constants/i18n';
import { colors, radius, spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useI18n } from '@/providers/LanguageProvider';

// The welcome tour (2026-12-06, owner request; the idea is from Finnit, the look is Unifyd's own): six pages on the
// splash blue, ending with Poof's introduction. `first` shows once per phone before sign-in; `replay` opens from the Home logo or Settings.

const PAGES: { key: string; Scene: (props: SceneProps) => React.ReactNode; title: TranslationKey; body: TranslationKey }[] = [
  { key: 'deck', Scene: DeckScene, title: 'welcome.deckTitle', body: 'welcome.deckBody' },
  { key: 'money', Scene: MoneyScene, title: 'welcome.moneyTitle', body: 'welcome.moneyBody' },
  { key: 'studies', Scene: StudiesScene, title: 'welcome.studiesTitle', body: 'welcome.studiesBody' },
  { key: 'wellbeing', Scene: WellbeingScene, title: 'welcome.wellbeingTitle', body: 'welcome.wellbeingBody' },
  { key: 'privacy', Scene: PrivacyScene, title: 'welcome.privacyTitle', body: 'welcome.privacyBody' },
  { key: 'poof', Scene: MeetPoofScene, title: 'welcome.poofTitle', body: 'welcome.poofBody' },
];

export function WelcomeTour({ mode, onFinish }: { mode: 'first' | 'replay'; onFinish: () => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    if (next !== page && next >= 0 && next < PAGES.length) setPage(next);
  };
  const goTo = (index: number) => { scrollRef.current?.scrollTo({ x: index * width, animated: !still }); setPage(index); };
  const primary = () => { if (last) onFinish(); else goTo(page + 1); };
  const label = last ? t(mode === 'first' ? 'welcome.letsGo' : 'welcome.done') : t(page === 0 ? 'welcome.getStarted' : 'welcome.next');

  return <View testID="welcome-tour" style={[styles.fill, { paddingTop: insets.top + spacing.space3, paddingBottom: insets.bottom + spacing.space5 }]}>
    <StatusBar style="light" />
    <View style={styles.top}>
      <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="Unifyd">
        <Image source={require('../../assets/brand/unifyd-logo-mark.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.wordmark}>Unifyd</Text>
      </View>
      {!last && <Pressable testID="welcome-skip" accessibilityRole="button" onPress={onFinish} hitSlop={8} style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
        <Text style={styles.skipText}>{t('welcome.skip')}</Text>
      </Pressable>}
    </View>
    <ScrollView ref={scrollRef} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.fill}>
      {PAGES.map(({ key, Scene, title, body }, index) => <View key={key} testID={`welcome-page-${key}`} style={[styles.page, { width }]}
        aria-hidden={index !== page} importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}>
        <View style={styles.scene}><Scene active={index === page} still={still} /></View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>{t(title)}</Text>
          <Text style={styles.body}>{t(body)}</Text>
        </View>
      </View>)}
    </ScrollView>
    <View style={styles.dots} accessible accessibilityLabel={t('welcome.pageOf', { page: page + 1, total: PAGES.length })}>
      {PAGES.map(({ key }, index) => <View key={key} style={[styles.dot, index === page && styles.dotActive]} />)}
    </View>
    <View style={styles.actions}>
      <Pressable testID="welcome-next" accessibilityRole="button" accessibilityLabel={label} onPress={primary} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>{label}</Text>
        <Ionicons name={last ? 'checkmark' : 'arrow-forward'} size={20} color={colors.brandBlue} />
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.brandBlue },
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.space6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  logo: { width: 22, height: 30, tintColor: colors.white },
  wordmark: { color: colors.white, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.space2 },
  skipText: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '600' },
  page: { flex: 1 },
  scene: { flex: 1, minHeight: 260, overflow: 'visible' },
  copy: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6, gap: spacing.space3, paddingTop: spacing.space4, minHeight: 200 },
  title: { color: colors.white, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8 },
  body: { color: 'rgba(255,255,255,0.86)', fontSize: 17, lineHeight: 25 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive: { width: 26, backgroundColor: colors.white },
  actions: { width: '100%', maxWidth: 568, alignSelf: 'center', paddingHorizontal: spacing.space6 },
  button: { minHeight: 58, borderRadius: radius.radiusFull, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.space2 },
  buttonText: { color: colors.brandBlue, fontSize: 17, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
