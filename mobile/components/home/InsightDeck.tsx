import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import { CardDeck } from '@/components/home/CardDeck';
import type { DeckCard, DeckIndicator } from '@/components/home/CardDeck';
import { colors, radius } from '@/constants/theme';
import { OnShadeAppearance, useAppearance } from '@/providers/AppearanceProvider';

export type InsightDeckCard = {
  key: string;
  name: string;
  /** The short word in the deck's tab row (default: `name`). */
  tab?: string;
  /**
   * `hero` uses the Home overview card's brand gradient; `plain` the standard card surface; `shade` a solid blue
   * module shade (`shade`, from `CARD_SHADES`) with white-on-blue tokens, like Home's module cards.
   */
  surface: 'hero' | 'plain' | 'shade';
  shade?: string;
  /** `goTo` brings another card to the front (for example a "swipe for more" hint); a single card gets a no-op. */
  render: (front: boolean, goTo: (index: number) => void) => ReactNode;
};

// One card height for every module's deck (Wallet, Studies, Mind), so the pages look the same (owner request 2026-11-15).
// It fits the fullest card of all three modules at normal text size (296 since 2026-12-23: at 272 Finance and Wellbeing
// outgrew it and no longer matched Studies); a card only grows past it when large system text needs more room, so
// nothing is ever cut off. A card that gains content must still fit here.
export const STANDARD_DECK_CARD_HEIGHT = 296;

/**
 * A page's insight cards (Wallet's Finance cards, the Studies cards) in the same stacked, swipeable deck as Home
 * (`CardDeck`: native paging, peeking cards, a word tab per card, Reduce Motion aware). Every deck uses the same standard card height
 * (`STANDARD_DECK_CARD_HEIGHT`); a deck grows past it only when its tallest card needs more room (large text), so
 * every card fits on any phone and text size, and it never shrinks while cards change. Cards change like slides in one fixed place (`stableFront`): there is no "back to overview" step.
 * The tab row under the deck names every card, so the cards carry no swipe guide (2026-12-06).
 * A single card is shown as a normal card with no deck affordances.
 */
export function InsightDeck({ cards, testID, dotLabel, indicator, onIndexChange }: {
  cards: InsightDeckCard[]; testID: string;
  /** What sits under the deck: word tabs (default) or dots that slide with the swipe. */
  indicator?: DeckIndicator;
  onIndexChange?: (index: number) => void;
  /** Accessible name of each tab, the screen-reader alternative to swiping. */
  dotLabel: (card: DeckCard, position: number, total: number) => string;
}) {
  const { tokens } = useAppearance();
  const [heights, setHeights] = useState<Record<string, number>>({});
  const measure = (key: string) => (event: LayoutChangeEvent) => {
    const next = Math.ceil(event.nativeEvent.layout.height);
    setHeights((current) => current[key] === next ? current : { ...current, [key]: next });
  };
  const surface = (card: InsightDeckCard, children: ReactNode, fill: boolean) => card.surface === 'hero'
    ? <LinearGradient colors={colors.brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill ? StyleSheet.absoluteFill : styles.single}>{children}</LinearGradient>
    : card.surface === 'shade' && card.shade
      ? <View style={[fill ? StyleSheet.absoluteFill : styles.single, styles.shade, { backgroundColor: card.shade }]}><OnShadeAppearance shade={card.shade}>{children}</OnShadeAppearance></View>
      : <View style={[fill ? StyleSheet.absoluteFill : styles.single, styles.plain, { backgroundColor: tokens.cardBackground, borderColor: tokens.border }]}>{children}</View>;

  if (cards.length === 1) {
    const [only] = cards;
    return <View testID={`${testID}-single`}>{surface(only, <View style={{ minHeight: STANDARD_DECK_CARD_HEIGHT }}>{only.render(true, () => undefined)}</View>, false)}</View>;
  }
  const height = Math.max(STANDARD_DECK_CARD_HEIGHT, ...cards.map((card) => heights[card.key] ?? 0));
  return <CardDeck
    testID={testID}
    height={height}
    dotLabel={dotLabel}
    indicator={indicator}
    onIndexChange={onIndexChange}
    stableFront
    flat
    cards={cards.map((card) => ({
      key: card.key,
      name: card.name,
      tab: card.tab,
      // At least the deck's height, so every card fills the same space; a taller card grows the deck.
      // The card's own content is measured, not the stretched page: measuring the page (which has minHeight: height)
      // let one briefly tall card (for example a reload after saving) grow the deck for good (fixed 2026-12-06).
      render: ({ front, goTo }) => surface(card, <View style={[styles.page, { minHeight: height }]}>
        <View onLayout={measure(card.key)}>{card.render(front, goTo)}</View>
      </View>, true),
    }))}
  />;
}

const styles = StyleSheet.create({
  single: { borderRadius: radius.radiusLg, overflow: 'hidden' },
  plain: { borderWidth: 1, borderRadius: radius.radiusLg },
  shade: { borderRadius: radius.radiusLg, overflow: 'hidden' },
  page: { justifyContent: 'space-between' },
});
