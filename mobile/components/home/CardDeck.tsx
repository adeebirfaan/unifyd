import type { ReactNode } from 'react';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/AppText';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';

import { radius, spacing, typography } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAppearance } from '@/providers/AppearanceProvider';
import { useI18n } from '@/providers/LanguageProvider';

export type DeckControls = { goTo: (index: number) => void; front: boolean };
/** `tab` is the short word shown in the deck's tab row (default: `name`). */
export type DeckCard = { key: string; name: string; tab?: string; render: (controls: DeckControls) => ReactNode };

/** Under the deck: a word per card (default), or dots whose accent pill slides with the swipe (Finance, 2026-12-06). */
export type DeckIndicator = 'tabs' | 'dots';

export const DECK_CARD_HEIGHT = 404;
const DOT_STEP = 28; // each dot's tap target width; the accent pill moves one step per card
const PEEK = 14; // visible strip of each card stacked behind the front card
const STACK_DEPTH = 2;
const isWeb = Platform.OS === 'web';
const useNative = !isWeb;
// React Native Web wraps each child of a paging ScrollView in its own container, which
// breaks the deck's stacking order. On the web the same snapping uses CSS scroll-snap.
const webSnapScroller = (isWeb ? { scrollSnapType: 'x mandatory' } : {}) as object;
const webSnapPage = (isWeb ? { scrollSnapAlign: 'start', scrollSnapStop: 'always' } : {}) as object;

/**
 * A stacked card deck built on a native horizontal paging scroll view, so the
 * phone's own scrolling handles swipes (and cooperates with the vertical page).
 * Each card's position, peek, and scale follow the scroll offset: upcoming cards
 * sit stacked behind the front card, and the front card slides away as you swipe.
 * Swipe, tap a peeking edge, or tap a word in the tab row under the deck (it names every card, so nobody has to
 * guess that more cards sit behind; 2026-12-06), or, with `indicator="dots"`, a dot whose accent pill slides with the swipe. Only the front card is interactive
 * or visible to screen readers.
 */
export type DeckOptions = {
  /** Card height (default: the Home deck's 404 pt). The deck grows past it when a card's text needs more room (large phone text). */
  height?: number;
  /** Test ID of the deck; each card is `${testID}-card-${key}` (default: Home's `card-deck` / `deck-card-${key}`). */
  testID?: string;
  /** Accessible names for the tabs, which are also the screen-reader alternative to swiping (default: Home's "Show {name} card"). */
  dotLabel?: (card: DeckCard, position: number, total: number) => string;
  /**
   * Cards swiped past keep their full size and fade out as they leave, instead of shrinking and staying behind at the
   * deck's left edge. Each card then simply takes the front place, like changing slides (Wallet's Finance deck).
   */
  stableFront?: boolean;
  /** No cards stacked behind the front card (the module decks, owner decision 2026-12-06): the word tabs change cards. Home keeps its stack. */
  flat?: boolean;
  /** Word tabs (default) or sliding dots under the deck. */
  indicator?: DeckIndicator;
  /** Called when a different card reaches the front (swipe, tap, or dot). */
  onIndexChange?: (index: number) => void;
};

export function CardDeck({ cards, height: baseHeight = DECK_CARD_HEIGHT, testID, dotLabel, stableFront = false, flat = false, indicator = 'tabs', onIndexChange }: { cards: DeckCard[] } & DeckOptions) {
  const { tokens } = useAppearance();
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  // The tallest card's real height, so larger phone text is never cut off (2026-12-25). Measured again when the text size changes.
  const { fontScale } = useWindowDimensions();
  const [grown, setGrown] = useState({ fontScale, height: 0 });
  const height = Math.max(baseHeight, grown.fontScale === fontScale ? grown.height : 0);
  const measure = (event: LayoutChangeEvent) => {
    const next = Math.ceil(event.nativeEvent.layout.height);
    if (next > height) setGrown((current) => current.fontScale === fontScale && current.height >= next ? current : { fontScale, height: next });
  };
  const [scrollX] = useState(() => new Animated.Value(0));
  // Tell the parent when a different card reaches the front (the effect event always calls the latest callback).
  const reportIndex = useEffectEvent((front: number) => onIndexChange?.(front));
  useEffect(() => { reportIndex(index); }, [index]);
  // Held in state (via a callback ref) so cards can be given goTo during render.
  const [scroller, setScroller] = useState<ScrollViewInstance | null>(null);
  const attachScroller = useCallback((node: ScrollViewInstance | null) => setScroller(node), []);

  const reduceMotion = useReducedMotion();
  const goTo = (target: number) => {
    const clamped = Math.max(0, Math.min(cards.length - 1, target));
    // Under Reduce Motion the chosen card comes forward without the sliding transition.
    scroller?.scrollTo({ x: clamped * width, animated: !reduceMotion });
  };

  // The scroller only exists while the deck has a width. Hidden screens (for example a tab on the web)
  // measure 0, so returning creates a new scroller at offset 0. Whenever a scroller mounts or the width
  // changes, put it back on the front card so the drawing, dots, and offset agree. The effect event reads
  // the latest index, so swiping (which changes the index) never re-runs this.
  const realign = useEffectEvent(() => { if (scroller && width) scroller.scrollTo({ x: index * width, animated: false }); });
  useEffect(() => { realign(); }, [scroller, width]);

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: useNative,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement } = event.nativeEvent;
      // A hidden web scroller can report offset zero before its layout updates.
      if (!layoutMeasurement.width) return;
      const page = Math.max(0, Math.min(cards.length - 1, Math.round(contentOffset.x / layoutMeasurement.width)));
      setIndex((current) => (current === page ? current : page));
    },
  });

  const peek = flat ? 0 : PEEK;
  const pageHeight = height + peek * STACK_DEPTH;
  // On a narrow phone (320 pt) four words only fit with tighter tabs.
  const narrow = width > 0 && width < 340;
  return (
    // Deck text is not selectable: on the web a drag would otherwise select text.
    <View style={styles.noSelect}>
      <View style={{ height: pageHeight }} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <Animated.ScrollView ref={attachScroller} testID={testID ?? 'card-deck'} horizontal pagingEnabled={!isWeb} showsHorizontalScrollIndicator={false}
            onScroll={onScroll} scrollEventThrottle={16} decelerationRate="fast" style={[styles.scroller, webSnapScroller]}>
            {cards.map((card, position) => {
              // p < 0: card is waiting behind the front; p = 0: front; p > 0: sliding out to the left.
              const p = Animated.subtract(Animated.divide(scrollX, width), position);
              const translateX = p.interpolate({ inputRange: [-(STACK_DEPTH + 1), 0, 1], outputRange: [-(STACK_DEPTH + 1) * width, 0, 0], extrapolate: 'clamp' });
              const translateY = p.interpolate({ inputRange: [-STACK_DEPTH, 0, 1], outputRange: [-STACK_DEPTH * peek, 0, 0], extrapolate: 'clamp' });
              const scale = p.interpolate({ inputRange: [-STACK_DEPTH, 0, 1], outputRange: [flat ? 1 : 1 - STACK_DEPTH * 0.04, 1, stableFront ? 1 : 0.96], extrapolate: 'clamp' });
              // Flat: only the next card waits (hidden exactly behind the front one) so a swipe reveals it; none show above.
              const depth = flat ? 1 : STACK_DEPTH;
              const opacity = p.interpolate({ inputRange: [-(depth + 0.6), -depth, 0, 0.75, 1], outputRange: [0, 1, 1, 1, stableFront ? 0 : 1], extrapolate: 'clamp' });
              const front = position === index;
              const peeking = !flat && position > index && position <= index + STACK_DEPTH;
              return (
                // box-none: the transparent page lets taps reach the peeking edge of the card behind.
                <View key={card.key} pointerEvents="box-none" style={[styles.page, webSnapPage, { width, height: pageHeight, paddingTop: peek * STACK_DEPTH, zIndex: cards.length - position }]}>
                  <Animated.View testID={testID ? `${testID}-card-${card.key}` : `deck-card-${card.key}`} aria-hidden={!front} importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
                    accessibilityElementsHidden={!front} pointerEvents={front ? 'auto' : 'box-none'}
                    style={[styles.card, { height, opacity, transform: [{ translateX }, { translateY }, { scale }], transformOrigin: 'top' }]}>
                    <View pointerEvents={front ? 'auto' : 'none'} style={StyleSheet.absoluteFill}><View onLayout={measure} style={styles.content}>{card.render({ goTo, front })}</View></View>
                    {/* The peeking edge of a waiting card brings it to the front. */}
                    {peeking && <Pressable style={styles.peek} onPress={() => goTo(position)} />}
                  </Animated.View>
                </View>
              );
            })}
          </Animated.ScrollView>
        )}
      </View>
      {indicator === 'dots' ? (
        <View style={styles.dots}>
          {cards.map((card, position) => {
            const active = position === index;
            return (
              <Pressable key={card.key} accessibilityRole="button" accessibilityLabel={dotLabel ? dotLabel(card, position, cards.length) : t('home.showCard', { name: card.name })}
                accessibilityState={{ selected: active }} aria-selected={active} onPress={() => goTo(position)} style={styles.dotTarget}>
                <View style={[styles.dot, { backgroundColor: tokens.subtleText }]} />
              </Pressable>
            );
          })}
          {/* The accent pill follows the scroll offset itself, so it glides between dots as the cards are dragged. */}
          {width > 0 && <Animated.View pointerEvents="none" style={[styles.dotActive, { backgroundColor: tokens.pageAccent, transform: [{
            translateX: scrollX.interpolate({ inputRange: [0, Math.max(1, (cards.length - 1) * width)], outputRange: [0, (cards.length - 1) * DOT_STEP], extrapolate: 'clamp' }),
          }] }]} />}
        </View>
      ) : (
        <View style={styles.tabs}>
          {cards.map((card, position) => {
            const active = position === index;
            return (
              <Pressable key={card.key} accessibilityRole="button" accessibilityLabel={dotLabel ? dotLabel(card, position, cards.length) : t('home.showCard', { name: card.name })}
                accessibilityState={{ selected: active }} aria-selected={active} onPress={() => goTo(position)} hitSlop={4}
                style={({ pressed }) => [styles.tab, narrow && styles.tabNarrow, { borderColor: active ? tokens.pageAccent : 'transparent' }, pressed && styles.pressed]}>
                <Text numberOfLines={1} style={[styles.tabText, narrow && styles.tabTextNarrow, { color: active ? tokens.pageAccent : tokens.mutedText }]}>{card.tab ?? card.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  noSelect: { userSelect: 'none' },
  scroller: { flex: 1, overflow: 'visible' },
  page: { paddingTop: PEEK * STACK_DEPTH },
  card: { borderRadius: radius.radiusLg, overflow: 'hidden' },
  // At least the card's height, and taller when its content needs it.
  content: { flexGrow: 1, flexShrink: 0 },
  peek: { position: 'absolute', left: 0, right: 0, top: 0, height: PEEK + spacing.space2 },
  // The selected word has a brand outline, like a secondary button; the others are muted words.
  tabs: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.space1, marginTop: spacing.space2 },
  tab: { minHeight: 36, flexShrink: 1, borderWidth: 1.5, borderRadius: radius.radiusFull, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  tabText: { ...typography.label, fontWeight: '600' },
  tabNarrow: { paddingHorizontal: spacing.space1 },
  tabTextNarrow: { fontSize: 12 },
  pressed: { opacity: 0.8 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', alignSelf: 'center', marginTop: spacing.space1 },
  dotTarget: { width: DOT_STEP, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: radius.radiusFull, opacity: 0.45 },
  dotActive: { position: 'absolute', top: (44 - 8) / 2, left: (DOT_STEP - 22) / 2, width: 22, height: 8, borderRadius: radius.radiusFull },
});
