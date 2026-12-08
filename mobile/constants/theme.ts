export const colors = {
  brandBlue: '#007AFB', brandCyan: '#34C1FC',
  brandGradient: ['#007AFB', '#34C1FC'] as const,
  background: '#0B0B0F', surface: '#17171C', surfaceElevated: '#23232A',
  border: '#2E2E37', textPrimary: '#F8FAFC', textSecondary: '#98A2B3',
  textTertiary: '#667085', success: '#22C55E', warning: '#F59E0B',
  danger: '#EF4444', white: '#FFFFFF', black: '#000000',
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';

/**
 * Whether students can choose Light or Dark. Off since the 2026-12 colour revamp (owner decision: Light only, blue and
 * white). The dark tokens and the saved preference are kept, so turning this back on restores dark mode.
 */
export const APPEARANCE_CHOICE = false;

// Spending-category colours for chart marks (the Finance donut and its legend dots). Data colours may be playful
// (owner request 2026-12-06); Unifyd blue stays the colour of every control. Checked with the dataviz validator on
// white: all pairs pass the normal-vision floor (worst 18.7) and contrast >= 3:1; colour-blind separation of the worst
// pair is 7.3, allowed because every slice is also named in the legend with its icon and slices have gaps. Red is
// left out, as it means "over budget". Not validated for the dark surface (the app is Light only).
export const categoryPalette = {
  food: '#EA580C',
  transport: '#007AFB',
  academic_materials: '#0D9488',
  personal: '#C026D3',
  other: '#92400E',
} as const;

// Task priority marks (2026-12-06, owner choice): red High, yellow Medium, green Low. Used only for flags and the row
// strip (graphics, about 3:1 or more on white); the priority word is always written or read aloud too.
export const priorityPalette = {
  high: '#D92D20',
  medium: '#CA8A04',
  low: '#16A34A',
} as const;

// Breathing break illustration only (owner request 2026-12-07: a calm, cosy scene with Poof on a green hill). The sky
// is a pale tint of the brand blue so the page still reads as Unifyd; text on it stays the light page tokens (≥ 6:1).
export const breathingScene = {
  skyTop: '#CFE5FF', skyMiddle: '#E2EFFF', skyBottom: '#F0F7FF',
  cloud: '#FFFFFF',
  sunCore: '#FFE7A3', sunRay: '#FFD56B', sunGlow: '#FFF3CF', ringTrack: 'rgba(255,255,255,0.7)',
  hillBack: '#CDEBD4', hillMiddle: '#B3E1BF', hillFront: '#9AD6AB',
  grass: '#5DBB7A', stem: '#4FAE6C', petal: '#FFFFFF', flowerCentre: '#FFCF4A',
} as const;

// The same hues, lightened for blue module shades (the Finance deck's Categories card, 2026-12-06): each keeps about
// 6:1 or more on Navy, where the darker brown and blue above would vanish. "Other" turns a neutral light slate.
export const categoryPaletteOnShade = {
  food: '#FDBA74',
  transport: '#7CC4FF',
  academic_materials: '#5EEAD4',
  personal: '#F0ABFC',
  other: '#CBD5E1',
} as const;

// Home deck data marks (2026-12-08 revamp, owner request: a bit of colour on each card). The cards stay blue; only
// the rings, bars and day dots are coloured, as light tints that keep about 3:1 or more on the blue shades and the
// gradient. Every mark also has its number or word beside it, so colour is never the only signal.
export const homeDeckPalette = {
  budget: '#FFD166', budgetOver: '#FFB4A8', tasks: '#86EFAC', checkIns: '#F9A8D4',
  done: '#86EFAC', overdue: '#FFB4A8', today: '#FFE08A', focus: '#A5B4FC',
  // Day dots by the day's mood level 1–5: warm for low, green for high (the face icon inside says the same).
  mood: ['#FDA4AF', '#FDBA74', '#FDE68A', '#BEF264', '#86EFAC'],
} as const;

// Profile row icons (2026-12-08 refinement, owner request: a bit of colour). Each row has its own hue on a soft tint
// of itself; the label and value are always written, so colour is decoration only. Icons keep about 3:1 on the tint.
export const profileAccents = {
  university: '#0066DB', faculty: '#0D9488', programme: '#7C3AED',
  language: '#15803D', settings: '#475467', tour: '#0E7490', legal: '#BE185D',
} as const;

// The approved dark palette is preserved verbatim (unused while APPEARANCE_CHOICE is off); later tokens get dark values too.
export const semanticThemes = {
  dark: {
    screenBackground: colors.background,
    screenText: colors.textPrimary,
    mutedText: colors.textSecondary,
    subtleText: colors.textTertiary,
    pageAccent: colors.brandCyan,
    errorText: colors.danger,
    successText: colors.success,
    cardBackground: colors.surface,
    cardElevated: colors.surfaceElevated,
    cardText: colors.textPrimary,
    cardMutedText: colors.textSecondary,
    cardErrorText: colors.danger,
    // Cards stay dark in both themes, so the amber warning reads the same on each.
    cardWarningText: colors.warning,
    modalScrim: 'rgba(0,0,0,0.7)',
    border: colors.border,
    navigationBackground: colors.surface,
    // Floating tab bar (2026-12-07): dark equivalents of the light navigation tokens.
    navigationBorder: colors.border,
    navigationInactive: colors.textSecondary,
    navigationActiveText: colors.brandCyan,
    navigationHighlight: 'rgba(52,193,252,0.18)',
    navigationFocusRing: colors.white,
    primaryButtonBorder: colors.white,
    primaryButtonBorderWidth: 0,
    actionInk: colors.background,
    homeAvatarOutline: colors.border,
    // A soft light disc keeps Poof's black cap and lines visible on the dark page.
    mascotBackdrop: '#E6F4FF',
    // Poof's chat-launcher speech bubble: a pale fill keeps Poof's dark outlines clear, with a cyan edge and blue glow.
    poofBubble: '#E6F4FF',
    poofBubbleBorder: colors.brandCyan,
    poofBubbleGlow: colors.brandBlue,
    destructiveBackground: '#B42318',
    destructiveForeground: colors.white,
    // Floating surfaces (toasts): fill and shadow strength.
    raisedBackground: colors.surfaceElevated,
    raisedShadowOpacity: 0.35,
    // The grey handle on a sheet that can be dragged (Home's sheet over the band).
    sheetHandle: '#4A4A55',
    // Bar charts: the highlighted bar (today, top subject) and the other bars.
    chartHighlight: colors.brandCyan,
    chartBar: colors.brandBlue,
    brandBlue: colors.brandBlue,
    brandCyan: colors.brandCyan,
    brandGradient: colors.brandGradient,
  },
  // Blue and white (2026-12 colour revamp, owner decision: Light only, AEON/ASNB method). White cards and sheets on a
  // light-grey page, dark text, and ONE blue accent: the `brandCyan` token keeps its name (219 uses) but here is the
  // deep Unifyd blue, readable as small text on white (5.4:1). The filled blue stays `brandBlue`.
  light: {
    screenBackground: '#F4F6FA',
    screenText: '#101828',
    mutedText: '#475467',
    subtleText: '#667085',
    pageAccent: '#0066DB',
    errorText: '#B42318',
    successText: '#027A48',
    cardBackground: colors.white,
    cardElevated: '#EEF2F7',
    cardText: '#101828',
    cardMutedText: '#475467',
    cardErrorText: '#B42318',
    // A darker amber, so warnings stay readable on white cards.
    cardWarningText: '#B54708',
    modalScrim: 'rgba(16,24,40,0.45)',
    border: '#E4E7EC',
    // Floating tab bar (2026-12-07): translucent blue-white pill, sliding blue selection.
    navigationBackground: 'rgba(242,247,255,0.88)',
    navigationBorder: '#C8D9EF',
    navigationInactive: '#354B65',
    navigationActiveText: '#004A9F',
    navigationHighlight: 'rgba(0,102,219,0.18)',
    navigationFocusRing: '#123B72',
    primaryButtonBorder: '#E4E7EC',
    primaryButtonBorderWidth: 1,
    // Icons drawn on a filled blue or green badge.
    actionInk: colors.white,
    homeAvatarOutline: '#D0D5DD',
    // The light page already shows Poof clearly, so no disc is drawn.
    mascotBackdrop: 'transparent',
    // On the light page the bubble is white with the blue edge, which keeps a 3:1 boundary contrast.
    poofBubble: colors.white,
    poofBubbleBorder: '#0066DB',
    poofBubbleGlow: '#0066DB',
    destructiveBackground: '#B42318',
    destructiveForeground: colors.white,
    // Floating surfaces (toasts): white with a soft shadow on the light page.
    raisedBackground: colors.white,
    raisedShadowOpacity: 0.12,
    // The grey handle on a sheet that can be dragged (Home's sheet over the band).
    sheetHandle: '#C4CAD3',
    // Bar charts on white: strong blue for the highlighted bar, a lighter blue (3.2:1 on white) for the others.
    chartHighlight: '#0066DB',
    chartBar: '#4F93E5',
    brandBlue: colors.brandBlue,
    brandCyan: '#0066DB',
    brandGradient: colors.brandGradient,
  },
} as const;

// Text uses Geist (Vercel, SIL Open Font License), bundled as one file per weight and loaded in
// app/_layout.tsx. Screens never name it: components/AppText.tsx picks the file from fontWeight.
// Money numbers use Geist Mono Medium (family name financeNumber), only through components/FinanceNumber.tsx.
/** The semantic colours of either appearance (what `useAppearance().tokens` returns). */
export type AppearanceTokens = (typeof semanticThemes)['dark'] | (typeof semanticThemes)['light'];

export const fonts = {
  financeNumber: 'UnifydFinanceNumber',
  regular: 'UnifydSans-Regular',
  medium: 'UnifydSans-Medium',
  semiBold: 'UnifydSans-SemiBold',
  bold: 'UnifydSans-Bold',
} as const;

export const spacing = {
  space1: 4, space2: 8, space3: 12, space4: 16,
  space5: 20, space6: 24, space8: 32,
} as const;

export const radius = {
  radiusSm: 12, radiusMd: 16, radiusLg: 24, radiusFull: 999,
} as const;

export const typography = {
  // Titles are Geist Medium with slightly tight spacing, the same treatment as the owner's portfolio headings.
  display: { fontSize: 32, fontWeight: '500', letterSpacing: -0.8 },
  screenTitle: { fontSize: 26, fontWeight: '500', letterSpacing: -0.6 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 16, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '600' },
  numeric: { fontSize: 28, fontWeight: '700' },
} as const;
