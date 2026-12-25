import { DarkTheme, Stack, ThemeProvider, router } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Text } from '@/components/AppText';

import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { WelcomeTour } from '@/components/welcome/WelcomeTour';
import { colors, fonts, spacing, typography } from '@/constants/theme';
import { clearFocusAlerts, observeFocusAlertTaps, refreshFocusAlerts } from '@/lib/focusNotifications';
import { suspendFocusSession } from '@/lib/focusStorage';
import { hasPendingFocusRounds, syncFocusRounds } from '@/lib/focusSync';
import { clearSubscriptionReminders, observeSubscriptionReminderTaps, syncSubscriptionReminders } from '@/lib/subscriptionReminders';
import { clearTaskReminders, observeTaskReminderTaps, syncTaskReminders } from '@/lib/taskReminders';
import { markWelcomeSeen, readWelcomeSeen } from '@/lib/welcomeTour';
import { AppearanceProvider, useAppearance } from '@/providers/AppearanceProvider';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { LanguageProvider, useI18n } from '@/providers/LanguageProvider';

function RootNavigator() {
  const { gate, session, error, retry, signOut } = useAuth();
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [signOutError, setSignOutError] = useState<string | null>(null);
  // The welcome tour shows once per phone before the first sign-in (2026-12-06). Not on web, where the e2e tests sign in.
  const [welcomeSeen, setWelcomeSeen] = useState<boolean | null>(Platform.OS === 'web' ? true : null);
  useEffect(() => {
    if (welcomeSeen !== null) return;
    let active = true;
    void readWelcomeSeen().then((seen) => { if (active) setWelcomeSeen(seen); });
    return () => { active = false; };
  }, [welcomeSeen]);
  // The bundled fonts load before any screen shows, so text never flashes in another font.
  // If they fail to load, the app continues in the system font.
  const [fontsLoaded, fontError] = useFonts({
    [fonts.financeNumber]: require('../assets/fonts/GeistMono-Medium.ttf'),
    [fonts.regular]: require('../assets/fonts/Geist-Regular.ttf'),
    [fonts.medium]: require('../assets/fonts/Geist-Medium.ttf'),
    [fonts.semiBold]: require('../assets/fonts/Geist-SemiBold.ttf'),
    [fonts.bold]: require('../assets/fonts/Geist-Bold.ttf'),
  });

  if (gate === 'loading' || (!fontsLoaded && !fontError) || (gate === 'signedOut' && welcomeSeen === null)) {
    return (
      <View style={[styles.center, { backgroundColor: tokens.screenBackground }]}>
        <ActivityIndicator size="large" color={tokens.brandCyan} />
        <Text style={[styles.message, { color: tokens.mutedText }]}>{t('gate.opening')}</Text>
      </View>
    );
  }

  if (gate === 'signedOut' && welcomeSeen === false) {
    return <WelcomeTour mode="first" onFinish={() => { setWelcomeSeen(true); void markWelcomeSeen(); }} />;
  }

  if (gate === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: tokens.screenBackground }]}>
        <Text style={[styles.heading, { color: tokens.screenText }]}>{t('gate.pause')}</Text>
        <Text style={[styles.message, { color: tokens.mutedText }]}>{error === 'We could not check your session. Please try again.' ? t('gate.sessionError') : t('gate.profileError')}</Text>
        <View style={styles.action}><PrimaryButton onPress={() => { void retry(); }}>{t('gate.retry')}</PrimaryButton></View>
        {session && (
          <Pressable onPress={() => { void signOut().then(setSignOutError).catch(() => setSignOutError('We could not sign you out. Please try again.')); }} accessibilityRole="button" style={styles.signOutButton}>
            <Text style={[styles.signOut, { color: tokens.pageAccent }]}>{t('common.signOut')}</Text>
          </Pressable>
        )}
        {signOutError && <Text style={[styles.error, { color: tokens.errorText }]}>{t('common.signOutError')}</Text>}
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tokens.screenBackground } }}>
      <Stack.Protected guard={gate === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={gate === 'onboarding'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={gate === 'ready'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="add-expense" />
        <Stack.Screen name="scan-receipt" />
        <Stack.Screen name="set-budget" />
        <Stack.Screen name="expense-detail" />
        <Stack.Screen name="edit-expense" />
        <Stack.Screen name="add-task" />
        <Stack.Screen name="task-detail" />
        <Stack.Screen name="edit-task" />
        <Stack.Screen name="my-semester" />
        <Stack.Screen name="timetable" />
        <Stack.Screen name="timetable-entry" />
        <Stack.Screen name="timetable-import" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="streak" />
        <Stack.Screen name="rewards" />
        <Stack.Screen name="focus" />
        <Stack.Screen name="focus-insights" />
        <Stack.Screen name="subscriptions" />
        <Stack.Screen name="subscription-entry" />
        <Stack.Screen name="split-bills" />
        <Stack.Screen name="split-bill" />
        <Stack.Screen name="split-bill-entry" />
        <Stack.Screen name="split-request" />
        <Stack.Screen name="payment-qr" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="get-help" />
        <Stack.Screen name="trusted-contact" />
        <Stack.Screen name="breathing" />
        <Stack.Screen name="how-have-you-been" />
        <Stack.Screen name="journal" />
        <Stack.Screen name="journal-entry" />
        <Stack.Screen name="privacy-policy" />
        <Stack.Screen name="terms-of-use" />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    // The gesture root lets the Journal page move stickers and text with drag, pinch and twist (2026-12-08).
    <GestureHandlerRootView style={styles.gestureRoot}><AuthProvider><LanguageProvider><AppearanceProvider><AppTheme /></AppearanceProvider></LanguageProvider></AuthProvider></GestureHandlerRootView>
  );
}

function AppTheme() {
  const { mode, tokens } = useAppearance();
  const navigationTheme = {
    ...DarkTheme,
    dark: mode === 'dark',
    colors: { ...DarkTheme.colors, background: tokens.screenBackground, card: tokens.cardBackground, text: tokens.screenText, border: tokens.border, primary: tokens.brandBlue },
  };
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
      <TaskReminderCoordinator />
      <RootNavigator />
    </ThemeProvider>
  );
}

function TaskReminderCoordinator() {
  const { gate, session } = useAuth();
  const { language } = useI18n();
  const userId = session?.user.id;
  // The last signed-in student, so sign-out can pause their focus timer (its finished blocks stay on the device).
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    if (gate === 'signedOut') {
      void clearTaskReminders(); void clearSubscriptionReminders(); void clearFocusAlerts();
      if (lastUserId.current) void suspendFocusSession(lastUserId.current).catch(() => undefined);
      lastUserId.current = null;
      return;
    }
    if (gate !== 'ready' || !userId) return;
    lastUserId.current = userId;
    void syncTaskReminders(userId, language);
    void syncSubscriptionReminders(userId, language);
    void refreshFocusAlerts(userId, language);
    void syncFocusRounds(userId);
    // Kept focus rounds still waiting (no network earlier) are retried every minute while the app is open.
    const focusRetry = setInterval(() => { if (hasPendingFocusRounds(userId)) void syncFocusRounds(userId); }, 60_000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') { void syncTaskReminders(userId, language); void syncSubscriptionReminders(userId, language); void syncFocusRounds(userId); }
    });
    let active = true;
    let stopObserving: () => void = () => undefined;
    let stopSubscriptionObserving: () => void = () => undefined;
    void observeTaskReminderTaps(userId, (taskId) => router.push({ pathname: '/task-detail', params: { id: taskId } }))
      .then((stop) => { if (active) stopObserving = stop; else stop(); })
      .catch(() => undefined);
    void observeSubscriptionReminderTaps(userId, () => router.push('/subscriptions'))
      .then((stop) => { if (active) stopSubscriptionObserving = stop; else stop(); })
      .catch(() => undefined);
    let stopFocusObserving: () => void = () => undefined;
    void observeFocusAlertTaps(userId, () => router.push('/focus'))
      .then((stop) => { if (active) stopFocusObserving = stop; else stop(); })
      .catch(() => undefined);
    return () => { active = false; appState.remove(); clearInterval(focusRetry); stopObserving(); stopSubscriptionObserving(); stopFocusObserving(); };
  }, [gate, userId, language]);

  return null;
}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.space4, padding: spacing.space6, backgroundColor: colors.background },
  heading: { ...typography.screenTitle, color: colors.textPrimary, textAlign: 'center' },
  message: { ...typography.body, color: colors.textSecondary, textAlign: 'center', lineHeight: 23 },
  action: { width: '100%', maxWidth: 300, marginTop: spacing.space3 },
  signOutButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.space3 },
  signOut: { ...typography.body, color: colors.brandCyan },
  error: { ...typography.label, color: colors.danger, textAlign: 'center' },
});
