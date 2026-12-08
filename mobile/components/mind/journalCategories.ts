import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import type { JournalCategory } from '@/lib/journal';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Journal category icons and hues (2026-12-08). The name is always written beside them, so colour is decoration only. */
export const JOURNAL_CATEGORY_ICON: Record<JournalCategory, IconName> = {
  study: 'book-outline', personal: 'person-outline', family_friends: 'people-outline',
  health: 'fitness-outline', gratitude: 'sparkles-outline', other: 'pricetag-outline',
};

export const JOURNAL_CATEGORY_COLOUR: Record<JournalCategory, string> = {
  study: '#0066DB', personal: '#7C3AED', family_friends: '#BE185D',
  health: '#15803D', gratitude: '#B45309', other: '#475467',
};
