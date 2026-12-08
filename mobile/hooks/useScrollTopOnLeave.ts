import { useFocusEffect, useNavigation } from 'expo-router';
import type { RefObject } from 'react';
import { useCallback, useRef } from 'react';
import type { ScrollViewInstance, SectionListInstance } from 'react-native';

/**
 * Puts a tab page back at its start after the student switches to another tab (owner request 2026-12-06): coming back
 * to a module always starts from the top, not where it was left. It resets on leaving (so nothing jumps on return)
 * and again on return, because a page that is already hidden (on the web) cannot be scrolled.
 * Opening a screen on top of the tab (an expense, Add task) keeps the place: then the tab bar itself loses focus,
 * while a tab switch leaves it focused.
 * `top` is the start offset (Home's is the folded line); `onReset` resets any other page state, and must be stable.
 */
export function useScrollTopOnLeave(ref: RefObject<ScrollViewInstance | SectionListInstance | null>, top?: RefObject<number>, onReset?: () => void) {
  const navigation = useNavigation();
  const pending = useRef(false);
  useFocusEffect(useCallback(() => {
    const reset = () => {
      const y = top ? top.current : 0;
      const node = ref.current;
      if (node && 'scrollToLocation' in node) node.getScrollResponder()?.scrollTo({ y, animated: false });
      else node?.scrollTo({ y, animated: false });
      if (onReset) onReset();
    };
    let frame: number | null = null;
    // One frame later, once the page is shown again (a hidden web page ignores scrolling).
    if (pending.current) { pending.current = false; frame = requestAnimationFrame(reset); }
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (!navigation.getParent()?.isFocused()) return;
      pending.current = true;
      reset();
    };
  }, [navigation, ref, top, onReset]));
}
