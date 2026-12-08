import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import type { PinchGesture, RotationGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/AppText';
import { JournalSticker } from '@/components/mind/JournalSticker';
import { clampItem, MAX_SCALE, MIN_SCALE, PAGE_RATIO } from '@/lib/journal';
import type { ItemPlacement, PageItem, PageLayout } from '@/lib/journal';

/** Page measures, in page widths, so a thumbnail is the same page drawn smaller. */
const LINE = 0.07;
const FIRST_LINE = 0.13;
const MARGIN = 0.09;
const STICKER = 0.28;
const TEXT_WIDTH = 0.8;
const FONT = 0.042;

/** Notebook paper colours (warm white, pale blue rules, pink margin); the ink stays dark for contrast. */
export const PAPER = { sheet: '#FFFDF8', edge: '#EDE5D3', rule: '#D5E3F5', margin: '#F3B5C2', ink: '#1F2A44', select: '#007AFB' } as const;

type Handlers = {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPlace: (id: string, placement: ItemPlacement) => void;
  onEditText: (id: string) => void;
  itemLabel: (item: PageItem) => string;
  /** True while fingers are moving an item, so the screen can stop scrolling. */
  onMoving?: (moving: boolean) => void;
  disabled?: boolean;
};

/** The page's live two-finger change to the chosen item: size factor and extra turn, applied until the fingers lift. */
type PageTouch = { factor: SharedValue<number>; turn: SharedValue<number>; fingers: SharedValue<number>; gestures: [PinchGesture, RotationGesture] };

/**
 * A lined notebook page (Journal scrapbook, 2026-12-08). Read-only when no handlers are given (list thumbnails);
 * editable otherwise: drag an item to move it; pinch or twist with two fingers anywhere on the page to resize or
 * turn the chosen item (owner report 2026-12-08: pinching on a small sticker did not work, so the two-finger gestures
 * belong to the whole page). Touching an item chooses it; tapping a chosen text box edits it; tapping blank paper
 * clears the choice. Moves run on the UI thread and are saved once all fingers lift.
 */
export function NotebookPage({ layout, width, handlers, testID, thumbnail }: { layout: PageLayout; width: number; handlers?: Handlers; testID?: string; thumbnail?: boolean }) {
  if (handlers) return <EditablePage layout={layout} width={width} handlers={handlers} testID={testID} />;
  return <ReadPage layout={layout} width={width} testID={testID} thumbnail={thumbnail} />;
}

/**
 * A text box may hold more than one page of writing (up to 5000 characters, and older entries open as one box), so
 * the page grows below its usual height to fit the lowest text box, with more lines (rex review 2026-12-08: long
 * entries were cut off). Heights come from each text box's layout; a thumbnail keeps the usual height.
 */
function usePageHeight(layout: PageLayout, width: number) {
  const [heights, setHeights] = useState<Record<string, number>>({});
  const measure = useCallback((id: string, height: number) => setHeights((current) => (current[id] === height ? current : { ...current, [id]: height })), []);
  let bottom = PAGE_RATIO * width;
  for (const item of layout.items) {
    const height = item.kind === 'text' ? heights[item.id] : undefined;
    // Scaling is about the centre, so the drawn bottom is half the height below the centre, times the scale.
    if (height) bottom = Math.max(bottom, item.y * width + height * (1 + item.scale) / 2 + LINE * width);
  }
  return [bottom, measure] as const;
}

function ReadPage({ layout, width, testID, thumbnail }: { layout: PageLayout; width: number; testID?: string; thumbnail?: boolean }) {
  const [height, measure] = usePageHeight(layout, width);
  return <Paper width={width} height={thumbnail ? PAGE_RATIO * width : height} testID={testID}>
    {layout.items.map((item) => <View key={item.id} pointerEvents="none" style={[styles.item, { transform: [{ translateX: item.x * width }, { translateY: item.y * width }, { rotate: `${item.rotation}rad` }, { scale: item.scale }] }]}>
      <View style={[styles.frame, framePad(item, width)]} onLayout={item.kind === 'text' && !thumbnail ? (event) => measure(item.id, event.nativeEvent.layout.height) : undefined}>
        <ItemArt item={item} width={width} />
      </View>
    </View>)}
  </Paper>;
}

function Paper({ width, height, testID, children }: { width: number; height: number; testID?: string; children: ReactNode }) {
  const lines = Math.max(0, Math.floor((height / width - FIRST_LINE) / LINE) + 1);
  return <View testID={testID} style={[styles.sheet, { width, height, borderRadius: Math.max(4, width * 0.03) }]}>
    {Array.from({ length: lines }, (_, index) => (
      <View key={index} pointerEvents="none" style={[styles.rule, { top: (FIRST_LINE + index * LINE) * width, height: Math.max(0.5, width * 0.0025) }]} />
    ))}
    <View pointerEvents="none" style={[styles.margin, { left: MARGIN * width, width: Math.max(0.5, width * 0.003) }]} />
    {children}
  </View>;
}

function EditablePage({ layout, width, handlers, testID }: { layout: PageLayout; width: number; handlers: Handlers; testID?: string }) {
  const factor = useSharedValue(1);
  const turn = useSharedValue(0);
  const fingers = useSharedValue(0);
  const [height, measure] = usePageHeight(layout, width);
  const { selectedId, onPlace, onMoving, disabled } = handlers;

  // Saves the two-finger change to the chosen item. When the saved values do not change (already at a limit), the
  // live change is cleared here; otherwise the item clears it when its new size arrives, so nothing flickers.
  const commit = (scaleBy: number, turnBy: number) => {
    onMoving?.(false);
    const item = layout.items.find((candidate) => candidate.id === selectedId);
    if (!item) { factor.set(1); turn.set(0); return; }
    const placed = clampItem({ ...item, scale: item.scale * scaleBy, rotation: item.rotation + turnBy });
    if (placed.scale === item.scale && placed.rotation === item.rotation) { factor.set(1); turn.set(0); return; }
    onPlace(item.id, { scale: placed.scale, rotation: placed.rotation });
  };
  const startMoving = () => onMoving?.(true);
  const activate = () => { 'worklet'; const count = fingers.get() + 1; fingers.set(count); if (count === 1) scheduleOnRN(startMoving); };
  const deactivate = () => { 'worklet'; const count = Math.max(0, fingers.get() - 1); fingers.set(count); if (count === 0) scheduleOnRN(commit, factor.get(), turn.get()); };

  const pinch = usePinchGesture({
    enabled: !disabled,
    onActivate: () => { 'worklet'; activate(); },
    onUpdate: (event) => { 'worklet'; factor.set(event.scale); },
    onDeactivate: () => { 'worklet'; deactivate(); },
  });
  const twist = useRotationGesture({
    enabled: !disabled,
    onActivate: () => { 'worklet'; activate(); },
    onUpdate: (event) => { 'worklet'; turn.set(event.rotation); },
    onDeactivate: () => { 'worklet'; deactivate(); },
  });
  const both = useSimultaneousGestures(pinch, twist);
  const touch: PageTouch = { factor, turn, fingers, gestures: [pinch, twist] };

  return <GestureDetector gesture={both}>
    <View collapsable={false}>
      <Paper width={width} height={height} testID={testID}>
        <Pressable testID={testID ? `${testID}-paper` : undefined} accessible={false} style={StyleSheet.absoluteFill} onPress={() => handlers.onSelect(null)} />
        {layout.items.map((item) => <EditableItem key={item.id} item={item} width={width} handlers={handlers} selected={selectedId === item.id} touch={touch} onMeasure={measure} />)}
      </Paper>
    </View>
  </GestureDetector>;
}

/** Stickers get a wider touch frame; used by the page and its thumbnail alike so positions match. */
const framePad = (item: PageItem, width: number) => ({ padding: item.kind === 'sticker' ? Math.max(1, width * 0.04) : 2 });

function ItemArt({ item, width }: { item: PageItem; width: number }) {
  if (item.kind === 'sticker') return <JournalSticker id={item.sticker} size={STICKER * width} />;
  return <Text style={{ width: TEXT_WIDTH * width, fontSize: FONT * width, lineHeight: LINE * width, color: PAPER.ink }}>{item.text}</Text>;
}

function EditableItem({ item, width, handlers, selected, touch, onMeasure }: { item: PageItem; width: number; handlers: Handlers; selected: boolean; touch: PageTouch; onMeasure: (id: string, height: number) => void }) {
  const x = useSharedValue(item.x * width);
  const y = useSharedValue(item.y * width);
  const scale = useSharedValue(item.scale);
  const rotation = useSharedValue(item.rotation);
  const start = useSharedValue({ x: 0, y: 0 });
  const dragging = useSharedValue(false);
  // Whether the item was already chosen when the finger went down: only then does a tap on text open the editor.
  const isSelected = useSharedValue(selected);
  const wasSelected = useSharedValue(false);
  const { factor, turn, fingers, gestures } = touch;

  // A saved change (toolbar, two-finger change, new page width) moves the item to its stored place, never mid-drag.
  // The chosen item also clears the page's live two-finger change in the same step, so the size does not jump, but
  // only once no pinch or twist is still under way (a drag that ends mid-pinch must not reset the pinch; rex review).
  useEffect(() => {
    if (dragging.get()) return;
    x.set(item.x * width); y.set(item.y * width); scale.set(item.scale); rotation.set(item.rotation);
    if (isSelected.get() && fingers.get() === 0) { factor.set(1); turn.set(0); }
  }, [item.x, item.y, item.scale, item.rotation, width, x, y, scale, rotation, dragging, isSelected, factor, turn, fingers]);
  useEffect(() => { isSelected.set(selected); }, [selected, isSelected]);

  const { onSelect, onPlace, onEditText, onMoving, disabled } = handlers;
  // Kept on the page; the drawn item snaps to the saved place even when that equals the old one.
  const commit = () => {
    const placed = clampItem({ ...item, x: x.get() / width, y: y.get() / width });
    x.set(placed.x * width); y.set(placed.y * width);
    onMoving?.(false);
    onPlace(item.id, { x: placed.x, y: placed.y });
  };
  const started = () => onMoving?.(true);
  const choose = () => onSelect(item.id);
  const tapped = (already: boolean) => { if (already && item.kind === 'text') onEditText(item.id); else onSelect(item.id); };

  const pan = usePanGesture({
    enabled: !disabled, minDistance: 6, simultaneousWith: gestures,
    onBegin: () => { 'worklet'; wasSelected.set(isSelected.get()); scheduleOnRN(choose); },
    onActivate: () => { 'worklet'; start.set({ x: x.get(), y: y.get() }); dragging.set(true); scheduleOnRN(started); },
    onUpdate: (event) => { 'worklet'; x.set(start.get().x + event.translationX); y.set(start.get().y + event.translationY); },
    onDeactivate: () => { 'worklet'; dragging.set(false); scheduleOnRN(commit); },
  });
  const tap = useTapGesture({ enabled: !disabled, onActivate: () => { 'worklet'; scheduleOnRN(tapped, wasSelected.get()); } });
  const gesture = useSimultaneousGestures(pan, tap);

  const moved = useAnimatedStyle(() => {
    const live = isSelected.get();
    const size = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale.get() * (live ? factor.get() : 1)));
    return { transform: [{ translateX: x.get() }, { translateY: y.get() }, { rotate: `${rotation.get() + (live ? turn.get() : 0)}rad` }, { scale: size }] };
  });

  return <GestureDetector gesture={gesture}>
    <Animated.View testID={`page-item-${item.id}`} accessible accessibilityRole="button" accessibilityLabel={handlers.itemLabel(item)} accessibilityState={{ selected }}
      style={[styles.item, moved]}>
      <View style={[styles.frame, framePad(item, width), selected && { borderColor: PAPER.select, borderStyle: 'dashed' }]}
        onLayout={item.kind === 'text' ? (event) => onMeasure(item.id, event.nativeEvent.layout.height) : undefined}>
        <ItemArt item={item} width={width} />
      </View>
    </Animated.View>
  </GestureDetector>;
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: PAPER.sheet, borderWidth: 1, borderColor: PAPER.edge, overflow: 'hidden' },
  rule: { position: 'absolute', left: 0, right: 0, backgroundColor: PAPER.rule },
  margin: { position: 'absolute', top: 0, bottom: 0, backgroundColor: PAPER.margin },
  item: { position: 'absolute', left: 0, top: 0 },
  frame: { borderWidth: 1.5, borderColor: 'transparent', borderRadius: 6 },
});
