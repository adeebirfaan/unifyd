import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/components/AppText";
import { BrandBand } from "@/components/BrandBand";
import { Avatar } from "@/components/Avatar";
import { PrimaryButton } from "@/components/auth/PrimaryButton";
import { CardDeck } from "@/components/home/CardDeck";
import { HomeInviteCard } from "@/components/home/HomeInviteCard";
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
import { StreakStrip } from "@/components/home/StreakStrip";
import { PoofPill } from "@/components/poof/PoofPill";
import { Screen } from "@/components/Screen";
import { useCheckInInvite } from "@/hooks/useCheckInInvite";
import { useNotificationBadge } from "@/hooks/useNotificationBadge";
import { useStreak } from "@/hooks/useStreak";
import { useReflectionInvite } from "@/hooks/useReflectionInvite";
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
import { loadDashboardFacts } from "@/lib/dashboardData";
import { greetingKey } from "@/lib/greeting";
import { localDateKey, shouldInviteReflection } from "@/lib/wellbeing";
import type { DashboardFacts } from "@/lib/dashboardFacts";
import { useAuth } from "@/providers/AuthProvider";
import { useAppearance } from "@/providers/AppearanceProvider";
import { useI18n } from "@/providers/LanguageProvider";

type FactsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; facts: DashboardFacts };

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
  const [reflectNotNow, snoozeReflect] = useReflectionInvite(userId);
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
        const facts = await loadDashboardFacts(userId);
        if (request === factsRequest.current)
          setFactsState({ status: "ready", facts });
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
    <View style={styles.page}>
      <Screen
        flush
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void refresh();
            }}
            tintColor={tokens.brandCyan}
            colors={[tokens.brandBlue]}
          />
        }
      >
        {/* Brand band (2026-12 colour revamp): white logo, the Poof pill at the centre (2026-12-06), then the greeting and avatar. */}
        <BrandBand>
          <View style={styles.brandRow}>
            <View style={styles.brandSide}>
              <Image
                testID="home-logo"
                source={require("../../assets/brand/unifyd-logo-mark.png")}
                style={[styles.logo, { tintColor: colors.white }]}
                resizeMode="contain"
                accessibilityRole="image"
                accessibilityLabel="Unifyd"
              />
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
          {/* The streak strip (2026-12-06) fills the band; it is left out until the streak has loaded. */}
          {streak && <StreakStrip streak={streak.streak} week={streak.week} onPress={() => router.push("/streak")} />}
        </BrandBand>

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

        {facts && (
          <CardDeck
            cards={[
              {
                key: "overview",
                name: t("home.cardOverview"),
                render: ({ front }) => (
                  <OverviewCard
                    facts={facts}
                    front={front}
                    memoryKey={`home-overview:${userId}`}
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
          <StreakMilestoneCard milestone={streak.milestone} onOpen={() => { dismissMilestone(); router.push("/streak"); }} onClose={dismissMilestone} />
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
          invite && (
            <HomeInviteCard
              testID="home-checkin-invite"
              icon="heart-outline"
              title={t("wellbeing.invite.title")}
              actionLabel={t("wellbeing.invite.checkIn")}
              onDismiss={dismissInvite}
              onAction={() => {
                dismissInvite();
                open("/(tabs)/mind");
              }}
            />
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
      </Screen>
      <PoofAssistant visible={poofOpen} onClose={() => setPoofOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.space3 },
  brandSide: { flex: 1, flexDirection: "row", alignItems: "center" },
  brandSideEnd: { justifyContent: "flex-end" },
  // The trimmed mark (no transparent margin), so its left edge lines up with the greeting below.
  logo: { width: 25, height: 36 },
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
