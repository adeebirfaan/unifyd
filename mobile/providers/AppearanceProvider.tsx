import { createContext, useContext, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { APPEARANCE_CHOICE, semanticThemes } from '@/constants/theme';
import type { ThemePreference } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type AppearanceTokens = (typeof semanticThemes)['dark'] | (typeof semanticThemes)['light'];

type AppearanceContextValue = {
  preference: ThemePreference;
  mode: 'light' | 'dark';
  tokens: AppearanceTokens;
  /** The page's own tokens, even inside `OnShadeAppearance` (for white chips that keep the validated chart colours). */
  baseTokens: AppearanceTokens;
  /** True inside `OnShadeAppearance`: the card is a blue shade and `tokens` carry white text. */
  onShade: boolean;
  savePreference: (value: ThemePreference) => Promise<string | null>;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function AppearanceProvider({ children }: PropsWithChildren) {
  const { profile, session, refreshProfile } = useAuth();
  const systemScheme = useColorScheme();
  const [pendingPreference, setPendingPreference] = useState<ThemePreference | null>(null);
  const [lastPreference, setLastPreference] = useState<ThemePreference | null>(() => isThemePreference(profile?.theme_preference) ? profile.theme_preference : null);
  const savedPreference: ThemePreference = profile
    ? (isThemePreference(profile.theme_preference) ? profile.theme_preference : 'dark')
    : (lastPreference ?? 'system');
  const preference = pendingPreference ?? savedPreference;
  // Light only while the choice is off (2026-12 colour revamp); the preference is still read so it can return.
  const mode = !APPEARANCE_CHOICE ? 'light' : preference === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : preference;

  // When the profile or its saved choice changes, remember it and drop any pending choice (set while rendering).
  const profileKey = `${profile?.id ?? ''}|${profile?.theme_preference ?? ''}`;
  const [seenKey, setSeenKey] = useState(profileKey);
  if (profileKey !== seenKey) {
    setSeenKey(profileKey);
    if (isThemePreference(profile?.theme_preference)) setLastPreference(profile.theme_preference);
    setPendingPreference(null);
  }

  async function savePreference(value: ThemePreference): Promise<string | null> {
    if (!session || !profile) return 'Your profile is unavailable. Please try again.';
    setPendingPreference(value);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ theme_preference: value })
        .eq('id', session.user.id)
        .select('id')
        .single();
      if (error || !data) {
        setPendingPreference(null);
        return 'We could not save your appearance choice. Please try again.';
      }
      const refreshed = await refreshProfile();
      if (!refreshed) {
        setPendingPreference(null);
        return 'Your choice was saved, but we could not refresh your profile. Please try again.';
      }
      return null;
    } catch {
      setPendingPreference(null);
      return 'We could not save your appearance choice. Check your connection and try again.';
    }
  }

  const value = { preference, mode, tokens: semanticThemes[mode], baseTokens: semanticThemes[mode], onShade: false, savePreference };
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error('useAppearance must be used inside AppearanceProvider.');
  return value;
}

// Card colours on a blue module shade (the Home deck's `ON_SHADE` values): white text, soft white secondary text,
// translucent white chips and lines, and light status colours that keep about 4.5:1 on every shade.
const ON_SHADE_TOKENS = {
  cardText: '#FFFFFF', cardMutedText: 'rgba(255,255,255,0.82)', cardElevated: 'rgba(255,255,255,0.16)', border: 'rgba(255,255,255,0.22)',
  cardErrorText: '#FFD5D0', cardWarningText: '#FFE08A', brandCyan: '#FFFFFF', pageAccent: '#FFFFFF',
} as const;

/**
 * Children drawn on a blue module shade (the Finance deck's back cards, 2026-12-06) read white-on-blue tokens, so a
 * card written for the white surface works unchanged. `cardBackground` becomes the shade itself (for cut-out borders).
 */
export function OnShadeAppearance({ shade, children }: PropsWithChildren<{ shade: string }>) {
  const parent = useAppearance();
  const value = { ...parent, onShade: true, tokens: { ...parent.tokens, ...ON_SHADE_TOKENS, cardBackground: shade } as unknown as AppearanceTokens };
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}
