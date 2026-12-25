import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScrollViewInstance } from "react-native";
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/AppText";
import { BrandBand } from "@/components/BrandBand";
import { Avatar } from "@/components/Avatar";
import { PrimaryButton } from "@/components/auth/PrimaryButton";
import { CardDeck } from "@/components/home/CardDeck";
import { DeckSwipeHint } from "@/components/home/DeckSwipeHint";
import { HomeInviteCard } from "@/components/home/HomeInviteCard";
import { PoofNudgeCard } from "@/components/mind/PoofNudgeCard";
import { pillBarHeight } from "@/components/PillTabBar";
import {
  MoneyCard,
  OverviewCard,
  StudiesCard,
  WellbeingCard,
} from "@/components/home/DeckCards";
import { ShadePicker } from "@/components/home/ShadePicker";
import { PoofAssistant } from "@/components/poof/PoofAssistant";
import { NotificationBell } from "@/components/home/NotificationBell";
import { StreakMilestoneCard } from "@/components/home/StreakMilestoneCard";
import { STREAK_CHIP_HEIGHT, StreakChip, StreakStrip } from "@/components/home/StreakStrip";
import { PoofPill } from "@/components/poof/PoofPill";
import { useCheckInInvite } from "@/hooks/useCheckInInvite";
import { useFocusEffect } from "@/hooks/useFocusEffect";
import { useNotificationBadge } from "@/hooks/useNotificationBadge";
import { useStreak } from "@/hooks/useStreak";
import { useScrollTopOnLeave } from "@/hooks/useScrollTopOnLeave";
import { useReflectionInvite } from "@/hooks/useReflectionInvite";
import { useNudgeSnooze } from "@/hooks/useNudgeSnooze";
import { openCheckIn } from "@/lib/openCheckIn";
import { nudgeFor } from "@/lib/wellbeingNudges";
import { colors, radius, spacing, typography } from "@/constants/theme";
import {
  CARD_SHADES,
  DEFAULT_CARD_SHADES,
  cardShadesStorageKey,
  parseCardShades,
} from "@/lib/cardShades";
import type {
  CardShade,
  CardShadeChoice,
  ModuleCardKey,
} from "@/lib/cardShades";
import { homeDashboard, loadHomeDashboard } from "@/lib/dashboardData";
import type { HomeCards } from "@/lib/homeCards";
import { greetingKey } from "@/lib/greeting";
import { localDateKey, shouldInviteReflection } from "@/lib/wellbeing";
import type { DashboardFacts } from "@/lib/dashboardFacts";
import { useAuth } from "@/providers/AuthProvider";
import { useAppearance } from "@/providers/AppearanceProvider";
import { useI18n } from "@/providers/LanguageProvider";

type FactsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; facts: DashboardFacts; cards: HomeCards };

export default function HomeScreen() {
  const { profile, session } = useAuth();
  const userId = session?.user.id;
  const { tokens } = useAppearance();
  const { language, t } = useI18n();
  const firstName =
    profile?.full_name?.trim().split(/\s+/)[0] || t("home.there");
  const [factsState, setFactsState] = useState<FactsState>({
    status: "loading",
  });
  const [refreshing, setRefreshing] = useState(false);
  // Module card colours are a per-account, on-device choice; defaults apply until changed.
  const [shades, setShades] = useState<CardShadeChoice>({
    ...DEFAULT_CARD_SHADES,
  });
  const [picking, setPicking] = useState<ModuleCardKey | null>(null);
  const [poofOpen, setPoofOpen] = useState(false);
  const [invite, dismissInvite] = useCheckInInvite(userId);
  const unseenNotifications = useNotificationBadge(userId);
  const [streak, dismissMilestone] = useStreak(userId);
  // Home's sheet (2026-12-06): the white page slides over the pinned blue band. By default it covers the streak strip,
  // leaving the small chip under the greeting; pulling the sheet down (or tapping the chip or handle) shows the strip.
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [scrollY] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const touched = useRef(false);
  const [stripHeight, setStripHeight] = useState(0);
  const [stripOpen, setStripOpen] = useState(false);
  // The folded line is a hard stop (owner request 2026-12-06): while the strip is open or moving, the page is capped at
  // exactly the fold, so a swipe that covers the strip (and its momentum) stops there and never slides the cards under
  // the sheet's edge. Only once the page rests folded is the cap released, so a new swipe can reach content below.
  const [released, setReleased] = useState(false);
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // How far the sheet travels between covering the strip and showing it.
  const fold = streak && stripHeight > 0 ? Math.max(0, stripHeight - STREAK_CHIP_HEIGHT) : 0;
  useEffect(() => {
    const id = scrollY.addListener(({ value }) => { offset.current = value; });
    return () => scrollY.removeListener(id);
  }, [scrollY]);
  useEffect(() => {
    if (fold <= 0 || touched.current) return;
    // Start folded once the strip is measured (after the layout that added it).
    const frame = requestAnimationFrame(() => { scrollRef.current?.scrollTo({ y: fold, animated: false }); setReleased(true); });
    return () => cancelAnimationFrame(frame);
  }, [fold]);
  // Switching to another tab puts Home back to its default (strip covered) so a return starts fresh (owner request 2026-12-06).
  // The fold is read from a ref so a fold change while Home is open never triggers this.
  const foldRef = useRef(0);
  useEffect(() => { foldRef.current = fold; }, [fold]);
  useScrollTopOnLeave(scrollRef, foldRef, useCallback(() => { setStripOpen(false); setReleased(true); }, []));
  const clearRelease = () => { if (releaseTimer.current) clearTimeout(releaseTimer.current); releaseTimer.current = null; };
  useEffect(() => clearRelease, []);
  const showStrip = (open: boolean) => {
    touched.current = true;
    setStripOpen(open);
    clearRelease();
    if (open) setReleased(false);
    scrollRef.current?.scrollTo({ y: open ? 0 : fold, animated: true });
    if (!open) releaseTimer.current = setTimeout(() => setReleased(true), 400);
  };
  // At rest: folded releases the cap; anywhere above the fold keeps it.
  const settle = () => {
    if (fold <= 0) return;
    setStripOpen(offset.current < fold / 2);
    setReleased(offset.current >= fold - 1);
  };
  // A drag that ends without momentum settles after a moment; momentum (which may follow) cancels that and settles at its end.
  const endDrag = () => { clearRelease(); releaseTimer.current = setTimeout(settle, 150); };
  const range = Math.max(fold, 1);
  const stripOpacity = scrollY.interpolate({ inputRange: [0, range * 0.7], outputRange: [1, 0], extrapolate: "clamp" });
  const stripScale = scrollY.interpolate({ inputRange: [0, range], outputRange: [1, 0.96], extrapolate: "clamp" });
  const chipOpacity = scrollY.interpolate({ inputRange: [range * 0.4, range], outputRange: [0, 1], extrapolate: "clamp" });
  // The band is pinned only while the sheet slides between open and folded (and during the top bounce). Past the fold,
  // the band and the sheet scroll up together like a normal page (owner request 2026-12-06), so the sheet never slides
  // its cards under its own top edge and never covers the header.
  const bandShift = scrollY.interpolate(fold > 0
    ? { inputRange: [0, fold], outputRange: [0, fold], extrapolateLeft: "extend", extrapolateRight: "clamp" }
    : { inputRange: [-1, 0], outputRange: [-1, 0], extrapolateLeft: "extend", extrapolateRight: "clamp" });
  // Just tall enough that the sheet can reach the folded line; more height only when its content needs it.
  const [viewportHeight, setViewportHeight] = useState(0);
  const [bandHeight, setBandHeight] = useState(0);
  const sheetMinHeight = viewportHeight && bandHeight ? Math.max(0, viewportHeight + fold - bandHeight) : windowHeight;
  const [reflectNotNow, snoozeReflect] = useReflectionInvite(userId);
  const [nudgeNotNow, snoozeNudge] = useNudgeSnooze(userId);
  // Re-read on each visit so the greeting stays right if the app stays open across periods.
  const [hour, setHour] = useState(() => new Date().getHours());
  const factsRequest = useRef(0);

  const loadFacts = useCallback(
    async (pull = false) => {
      if (!userId) return;
      const request = ++factsRequest.current;
      if (!pull)
        setFactsState((current) =>
          current.status === "ready" ? current : { status: "loading" },
        );
      try {
        const { facts, cards } = await (pull ? loadHomeDashboard(userId) : homeDashboard.open(userId));
        if (request === factsRequest.current)
          setFactsState({ status: "ready", facts, cards });
      } catch {
        if (request === factsRequest.current)
          setFactsState({ status: "error" });
      }
    },
    [userId],
  );

  useEffect(() => {
    if (!userId) return;
    let active = true;
    AsyncStorage.getItem(cardShadesStorageKey(userId))
      .then((raw) => {
        if (active) setShades(parseCardShades(raw));
      })
      .catch(() => {
        if (active) setShades({ ...DEFAULT_CARD_SHADES });
      });
    return () => {
      active = false;
    };
  }, [userId]);

  function chooseShade(card: ModuleCardKey, shade: CardShade) {
    const next = { ...shades, [card]: shade };
    setShades(next);
    // A storage failure keeps the colour for this session rather than blocking the student.
    if (userId)
      AsyncStorage.setItem(
        cardShadesStorageKey(userId),
        JSON.stringify(next),
      ).catch(() => undefined);
  }

  useFocusEffect(
    useCallback(() => {
      setHour(new Date().getHours());
      void loadFacts();
    }, [loadFacts]),
  );

  async function refresh() {
    setRefreshing(true);
    await loadFacts(true);
    setRefreshing(false);
  }

  const facts = factsState.status === "ready" ? factsState.facts : null;
  const cards = factsState.status === "ready" ? factsState.cards : null;
  // Poof's heads-up (Studies, Finance and Wellbeing side by side); hidden for the day after Not now.
  const nudge = facts && nudgeNotNow !== undefined && nudgeNotNow !== localDateKey(new Date()) ? nudgeFor(facts) : null;
  const reflectInvite =
    !!facts &&
    reflectNotNow !== undefined &&
    shouldInviteReflection(
      facts.wellness.repeatedLowMood,
      reflectNotNow,
      localDateKey(new Date()),
    );
  const open = (path: "/(tabs)/wallet" | "/(tabs)/planner" | "/(tabs)/mind") =>
    router.navigate(path);

  return (
    <View style={[styles.page, { backgroundColor: tokens.screenBackground }]}>
      <Animated.ScrollView
        ref={scrollRef}
        testID="home-scroll"
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        snapToOffsets={fold > 0 ? [0, fold] : undefined}
        snapToEnd={false}
        decelerationRate={fold > 0 ? "fast" : "normal"}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        onScrollBeginDrag={() => { touched.current = true; clearRelease(); if (offset.current < fold - 1) setReleased(false); }}
        onScrollEndDrag={endDrag}
        onMomentumScrollBegin={clearRelease}
        onMomentumScrollEnd={settle}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refresh();
            }}
            tintColor={colors.white}
            colors={[tokens.brandBlue]}
          />
        }
      >
        {/* The band stays pinned (it moves down exactly as far as the page scrolls), under the sheet that follows it. */}
        <Animated.View onLayout={(event) => setBandHeight(event.nativeEvent.layout.height)} style={[styles.bandLayer, { transform: [{ translateY: bandShift }] }]}>
        {/* Brand band (2026-12 colour revamp): white logo, the Poof pill at the centre (2026-12-06), then the greeting and avatar. */}
        <BrandBand backdrop>
          <View style={styles.brandRow}>
            <View style={styles.brandSide}>
              {/* Tapping the logo replays the welcome tour (2026-12-06, as in Finnit). */}
              <Pressable testID="home-logo-button" accessibilityRole="button" accessibilityLabel={t("welcome.openFromLogo")} onPress={() => router.push("/welcome")} hitSlop={8} style={({ pressed }) => pressed && styles.logoPressed}>
                <Image
                  testID="home-logo"
                  source={require("../../assets/brand/unifyd-logo-mark.png")}
                  fadeDuration={0}
                  style={[styles.logo, { tintColor: colors.white }]}
                  resizeMode="contain"
                />
              </Pressable>
            </View>
            <PoofPill onPress={() => setPoofOpen(true)} />
            {/* The bell balances the logo, so the pill stays centred. */}
            <View style={[styles.brandSide, styles.brandSideEnd]}>
              <NotificationBell unseen={unseenNotifications} onPress={() => router.push("/notifications")} />
            </View>
          </View>
          <View style={styles.greetingRow}>
            <Text style={[styles.greeting, { color: colors.white }]}>
              {t(greetingKey(hour, language), { name: firstName })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("home.openProfile")}
              onPress={() => router.navigate("/(tabs)/profile")}
              style={({ pressed }) => [
                styles.avatarButton,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.avatarFrame}>
                <Avatar id={profile?.avatar_id} size={58} />
                <View
                  pointerEvents="none"
                  style={[
                    styles.avatarOutline,
                    { borderColor: "rgba(255,255,255,0.7)" },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.avatarBadge,
                  {
                    backgroundColor: tokens.cardBackground,
                    borderColor: colors.brandBlue,
                  },
                ]}
              >
                <Ionicons
                  name="settings-outline"
                  size={12}
                  color={tokens.cardText}
                />
              </View>
            </Pressable>
          </View>
          {/* The streak (2026-12-06): the full strip and the small chip share one place; the sheet's position cross-fades them.
              Both are left out until the streak has loaded. */}
          {streak && (
            <View>
              <Animated.View pointerEvents={stripOpen ? "auto" : "none"} accessibilityElementsHidden={!stripOpen} importantForAccessibility={stripOpen ? "auto" : "no-hide-descendants"}
                onLayout={(event) => setStripHeight(event.nativeEvent.layout.height)} style={{ opacity: stripOpacity, transform: [{ scale: stripScale }] }}>
                <StreakStrip streak={streak.streak} week={streak.week} onPress={() => router.push("/streak")} />
              </Animated.View>
              <Animated.View pointerEvents={stripOpen ? "none" : "box-none"} accessibilityElementsHidden={stripOpen} importantForAccessibility={stripOpen ? "no-hide-descendants" : "auto"}
                style={[styles.chipLayer, { opacity: chipOpacity }]}>
                <StreakChip days={streak.streak.days} onPress={() => showStrip(true)} />
              </Animated.View>
            </View>
          )}
        </BrandBand>
        </Animated.View>

        <Animated.View testID="home-sheet" style={[styles.sheet, { backgroundColor: tokens.screenBackground, paddingBottom: pillBarHeight(insets.bottom) + spacing.space4, ...(fold > 0 && !released ? { height: sheetMinHeight } : { minHeight: sheetMinHeight }) }]}>
          {/* The grey handle says the sheet moves; tapping it does the same as dragging, for screen readers too. */}
          <Pressable testID="home-sheet-handle" accessibilityRole="button" disabled={fold <= 0}
            accessibilityLabel={t(stripOpen ? "home.sheetHideStreak" : "home.sheetShowStreak")} onPress={() => showStrip(!stripOpen)} style={[styles.handleArea, { backgroundColor: tokens.screenBackground }]}>
            <View style={[styles.handle, { backgroundColor: tokens.sheetHandle }]} />
          </Pressable>
          <Animated.View style={styles.sheetInner}>

        {factsState.status === "loading" && (
          <View
            style={[
              styles.stateCard,
              {
                backgroundColor: tokens.cardBackground,
                borderColor: tokens.border,
              },
            ]}
          >
            <ActivityIndicator color={tokens.brandCyan} />
            <Text style={[styles.stateText, { color: tokens.cardMutedText }]}>
              {t("home.loading")}
            </Text>
          </View>
        )}
        {factsState.status === "error" && (
          <View
            style={[
              styles.stateCard,
              {
                backgroundColor: tokens.cardBackground,
                borderColor: tokens.border,
              },
            ]}
          >
            <Text
              style={[styles.stateText, { color: tokens.cardText }]}
              accessibilityRole="alert"
            >
              {t("home.loadError")}
            </Text>
            <PrimaryButton
              onPress={() => {
                void loadFacts();
              }}
            >
              {t("home.retry")}
            </PrimaryButton>
          </View>
        )}

        {facts && cards && (
          // Dots under the deck, as Finance, Studies and Wellbeing (owner request 2026-12-08); the hint names the cards.
          <CardDeck
            indicator="dots"
            cards={[
              {
                key: "overview",
                name: t("home.cardOverview"),
                render: ({ front, goTo }) => (
                  <OverviewCard
                    facts={facts}
                    cards={cards}
                    front={front}
                    memoryKey={`home-overview:${userId}`}
                    // The same swipe hint as the Finance, Studies and Wellbeing decks (owner request 2026-12-08).
                    hint={<DeckSwipeHint testID="home-deck-hint" play={front} label={t("home.deckHint", { names: `${t("home.panelMoney")} · ${t("home.panelStudies")} · ${t("home.panelWellbeing")}` })} onPress={() => goTo(1)} />}
                  />
                ),
              },
              {
                key: "money",
                name: t("home.panelMoney"),
                tab: t("tab.wallet"),
                render: ({ goTo, front }) => (
                  <MoneyCard
                    facts={facts}
                    cards={cards}
                    front={front}
                    memoryKey={`home-money:${userId}`}
                    shade={CARD_SHADES[shades.money]}
                    onCustomise={() => setPicking("money")}
                    onOverview={() => goTo(0)}
                    onOpen={() => open("/(tabs)/wallet")}
                  />
                ),
              },
              {
                key: "studies",
                name: t("home.panelStudies"),
                tab: t("tab.planner"),
                render: ({ goTo }) => (
                  <StudiesCard
                    facts={facts}
                    cards={cards}
                    shade={CARD_SHADES[shades.studies]}
                    onCustomise={() => setPicking("studies")}
                    onOverview={() => goTo(0)}
                    onOpen={() => open("/(tabs)/planner")}
                  />
                ),
              },
              {
                key: "wellbeing",
                name: t("home.panelWellbeing"),
                tab: t("tab.mind"),
                render: ({ goTo }) => (
                  <WellbeingCard
                    facts={facts}
                    cards={cards}
                    shade={CARD_SHADES[shades.wellbeing]}
                    onCustomise={() => setPicking("wellbeing")}
                    onOverview={() => goTo(0)}
                    onOpen={() => open("/(tabs)/mind")}
                  />
                ),
              },
            ]}
          />
        )}

        {streak?.milestone && (
          <StreakMilestoneCard milestone={streak.milestone} onOpen={() => { const voucher = streak.milestone?.voucher; dismissMilestone(); router.push(voucher ? "/rewards" : "/streak"); }} onClose={dismissMilestone} />
        )}

        {/* One wellbeing invite at a time: the reflection (low-mood rule, SRS-FR-1106) comes before the daily check-in (SRS-FR-1104). */}
        {reflectInvite ? (
          <HomeInviteCard
            testID="home-reflect-invite"
            icon="chatbubbles-outline"
            title={t("wellbeing.reflect.title")}
            actionLabel={t("wellbeing.breathe.start")}
            onDismiss={snoozeReflect}
            onAction={() => {
              snoozeReflect();
              router.push("/how-have-you-been");
            }}
          />
        ) : (
          invite ? (
            <HomeInviteCard
              testID="home-checkin-invite"
              icon="heart-outline"
              title={t("wellbeing.invite.title")}
              actionLabel={t("wellbeing.invite.checkIn")}
              onDismiss={dismissInvite}
              onAction={() => {
                dismissInvite();
                openCheckIn();
              }}
            />
          ) : (
            // Poof's heads-up comes last: only when neither invite is showing (2026-12-08).
            nudge && (
              <View style={{ marginTop: spacing.space4 }}>
                <PoofNudgeCard testID="home-nudge" nudge={nudge} onDismiss={snoozeNudge} />
              </View>
            )
          )
        )}

        <ShadePicker
          cardName={
            picking
              ? t(
                  picking === "money"
                    ? "home.panelMoney"
                    : picking === "studies"
                      ? "home.panelStudies"
                      : "home.panelWellbeing",
                )
              : null
          }
          value={picking ? shades[picking] : DEFAULT_CARD_SHADES.money}
          onChange={(shade) => {
            if (picking) chooseShade(picking, shade);
          }}
          onClose={() => setPicking(null)}
        />
          </Animated.View>
        </Animated.View>
        {/* iOS bounces past the end of the page: this carries the sheet's colour on, so the blue behind never shows under it.
            iOS only: Android and web do not bounce, and on web it would make the page longer. */}
        {Platform.OS === "ios" && <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: -windowHeight, height: windowHeight + 1, backgroundColor: tokens.screenBackground }} />}
      </Animated.ScrollView>
      {/* Keeps the status bar on blue when the sheet slides up past it. */}
      <View pointerEvents="none" style={[styles.statusCover, { height: insets.top }]} />
      <PoofAssistant visible={poofOpen} onClose={() => setPoofOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { flex: 1, backgroundColor: colors.brandBlue },
  scrollContent: { flexGrow: 1 },
  bandLayer: { zIndex: 0 },
  chipLayer: { position: "absolute", top: 0, left: 0 },
  // Bottom padding is small: the tab bar sits below the page (not over it), so content that fits stays locked.
  sheet: { zIndex: 1, overflow: "hidden", borderTopLeftRadius: radius.radiusLg, borderTopRightRadius: radius.radiusLg, paddingHorizontal: spacing.space6 },
  // The handle area stays above (and hides) the content scrolling under the sheet's held edge.
  handleArea: { height: 28, alignItems: "center", justifyContent: "center", zIndex: 1 },
  handle: { width: 40, height: 5, borderRadius: radius.radiusFull },
  sheetInner: { width: "100%", maxWidth: 520, alignSelf: "center", zIndex: 0 },
  statusCover: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.brandBlue },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.space3 },
  brandSide: { flex: 1, flexDirection: "row", alignItems: "center" },
  brandSideEnd: { justifyContent: "flex-end" },
  // The trimmed mark (no transparent margin), so its left edge lines up with the greeting below.
  logo: { width: 25, height: 36 },
  logoPressed: { opacity: 0.6 },
  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.space3,
  },
  avatarButton: {
    width: 62,
    height: 62,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.8 },
  avatarFrame: { width: 58, height: 58, borderRadius: 29, overflow: "hidden" },
  avatarBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarOutline: {
    ...StyleSheet.absoluteFill,
    borderRadius: 29,
    borderWidth: 1.5,
  },
  greeting: {
    ...typography.display,
    fontSize: 28,
    color: colors.textPrimary,
    lineHeight: 34,
    flex: 1,
  },
  stateCard: {
    borderRadius: radius.radiusLg,
    borderWidth: 1,
    padding: spacing.space5,
    gap: spacing.space4,
    alignItems: "stretch",
  },
  stateText: { ...typography.body, lineHeight: 22, textAlign: "center" },
});
