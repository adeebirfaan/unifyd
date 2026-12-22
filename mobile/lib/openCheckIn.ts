import { router } from 'expo-router';

/** Opens Wellbeing with the check-in card unfolded. The value is new each time, so a card folded since then opens again. */
export function openCheckIn() {
  router.navigate({ pathname: '/(tabs)/mind', params: { checkIn: String(Date.now()) } });
}
