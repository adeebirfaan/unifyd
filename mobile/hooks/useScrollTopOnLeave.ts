import { useNavigation } from 'expo-router';
import type { RefObject } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import type { ScrollViewInstance, SectionListInstance } from 'react-native';

import { useFocusEffect } from '@/hooks/useFocusEffect';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Puts a tab page back at its start after the student switches to another tab (owner request 2026-12-06): coming back
 * to a module always starts from the top, not where it was left. It resets on leaving (so nothing jumps on return)
 * and again on return, because a page that is already hidden (on the web) cannot be scrolled.
 * Opening a screen on top of the tab (an expense, Add task) keeps the place: then the tab bar itself loses focus,
 * while a tab switch leaves it focused.
 * Tapping the tab the student is already on scrolls back to the same start (owner request 2026-12-22), smoothly unless
 * Reduce Motion is on.
 * `top` is the start offset (Home's is the folded line); `onReset` resets any other page state, and must be stable.
 */
export function useScrollTopOnLeave(ref: RefObject<ScrollViewInstance | SectionListInstance | null>, top?: RefObject<number>, onReset?: () => void) {
  const navigation = useNavigation();
  const reduceMotion = useReducedMotion();
  const pending = useRef(false);
  const toStart = useCallback((animated: boolean) => {
    const y = top ? top.current : 0;
    const node = ref.current;
    if (node && 'scrollToLocation' in node) node.getScrollResponder()?.scrollTo({ y, animated });
    else node?.scrollTo({ y, animated });
    if (onReset) onReset();
  }, [ref, top, onReset]);
  useEffect(() => {
    // PillTabBar sends tabPress for every tap; a tap on another tab arrives before that page has focus, so it is ignored here.
    const tabs = navigation as unknown as { addListener: (type: 'tabPress', listener: () => void) => () => void };
    return tabs.addListener('tabPress', () => { if (navigation.isFocused()) toStart(!reduceMotion); });
  }, [navigation, reduceMotion, toStart]);
  useFocusEffect(useCallback(() => {
    const reset = () => toStart(false);
    let frame: number | null = null;
    // One frame later, once the page is shown again (a hidden web page ignores scrolling).
    if (pending.current) { pending.current = false; frame = requestAnimationFrame(reset); }
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (!navigation.getParent()?.isFocused()) return;
      pending.current = true;
      reset();
    };
  }, [navigation, toStart]));
}
