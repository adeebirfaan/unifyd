import { router } from 'expo-router';

import { WelcomeTour } from '@/components/welcome/WelcomeTour';

/** The welcome tour, replayed from the Home logo or Settings (2026-12-06). */
export default function WelcomeScreen() {
  return <WelcomeTour mode="replay" onFinish={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }} />;
}
