/**
 * PROTOTYPE: the Stadium parts Play, the Challenge page and the Match page share. Throwaway.
 * Builds on prototype-shell (backdrop, glass, numbers, motion) from #201.
 */
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { GlassView } from "expo-glass-effect";
import { ChevronLeft, CircleCheck, CircleX, Clock, PenLine, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { ScrollView, StyleSheet, Text, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { statusStyle, type StatusKind } from "../../lib/status-words";
import { FONT } from "../../theme/font-names";
import { StadiumBackdrop } from "../prototype-shell/Backdrop";
import { PressBounce } from "../prototype-shell/motion";
import { BigNumber, Eyebrow } from "../prototype-shell/parts";
import { glassAvailable } from "../prototype-shell/tab-bars";
import { TeamMark } from "../prototype-shell/TeamMark";
import { FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from "../prototype-shell/variant";

export const TOP_BAR = 56;

const STATUS_ICON: Record<string, LucideIcon> = {
  clock: Clock,
  "circle-check": CircleCheck,
  "pen-line": PenLine,
  "shield-check": ShieldCheck,
  "triangle-alert": TriangleAlert,
  "circle-x": CircleX,
};
const TONE: Record<string, { fg: string; bg: string; border: string }> = {
  warning: { fg: colors.warning, bg: "rgba(255,178,0,0.12)", border: "rgba(255,178,0,0.35)" },
  success: { fg: colors.success, bg: "rgba(0,253,147,0.10)", border: "rgba(0,253,147,0.32)" },
  destructive: { fg: colors.alert, bg: "rgba(255,90,90,0.12)", border: "rgba(255,90,90,0.35)" },
  muted: { fg: colors.textMuted, bg: "rgba(255,255,255,0.05)", border: colors.borderDefault },
};

/** A status as a chip: always the word plus its icon, so colour is never the only cue. */
export function StatusChip({ kind, label, size = "md" }: { kind: StatusKind; label?: string; size?: "sm" | "md" | "lg" }) {
  const s = statusStyle(kind);
  const t = TONE[s.tone]!;
  const font = size === "lg" ? 15 : size === "sm" ? 11.5 : 13;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 5,
        paddingHorizontal: size === "lg" ? 12 : 9,
        paddingVertical: size === "lg" ? 6 : 4,
        borderRadius: 999,
        backgroundColor: t.bg,
        borderWidth: 1,
        borderColor: t.border,
      }}
    >
      <Icon as={STATUS_ICON[s.icon]!} aria-hidden color={t.fg} size={font + 2} />
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: font, color: t.fg }}>{label ?? s.label}</Text>
    </View>
  );
}

/** A clock that ticks every second while the screen is open. */
export function useTicker(ms = 1000): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** "2d 4h", "4h 12m", "12m 05s", or null once it has passed. */
export function countdownText(deadlineIso: string | null | undefined, now: Date): string | null {
  if (!deadlineIso) return null;
  const left = Date.parse(deadlineIso) - now.getTime();
  if (left <= 0) return null;
  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

/** How much of the time from `fromIso` to `toIso` has gone, 0 to 1. */
export function elapsed(fromIso: string, toIso: string, now: Date): number {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  if (!(b > a)) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - a) / (b - a)));
}

/** A countdown with a bar that drains. Amber in its last fifth; the words always say it. */
export function DeadlineBar({
  label,
  deadline,
  from,
  now,
  passedText,
}: {
  label: string;
  deadline: string | null | undefined;
  from: string;
  now: Date;
  passedText: string;
}) {
  const text = countdownText(deadline, now);
  const gone = deadline ? elapsed(from, deadline, now) : 1;
  const urgent = gone > 0.8;
  return (
    <View
      accessible
      accessibilityLabel={text ? `${label}, ${text} left` : passedText}
      style={{ gap: 8 }}
    >
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: text ? (urgent ? colors.warning : colors.textPrimary) : colors.textMuted, fontVariant: ["tabular-nums"] }}>
          {text ? `${text} left` : passedText}
        </Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.07)", overflow: "hidden" }}>
        <View style={{ width: `${Math.round((1 - gone) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: urgent ? colors.warning : colors.textSecondary }} />
      </View>
    </View>
  );
}

/** Two crests facing each other, with each Team's Elo under it. */
export function Versus({
  home,
  away,
  middle,
  size = 64,
}: {
  home: { id: string; name: string; elo?: number | null; tag?: string };
  away: { id: string; name: string; elo?: number | null; tag?: string };
  middle?: React.ReactNode;
  size?: number;
}) {
  const side = (t: typeof home) => (
    <View
      accessible
      accessibilityLabel={`${t.name}${t.elo != null ? `, ${Math.round(t.elo)} Elo` : ""}${t.tag ? `, ${t.tag}` : ""}`}
      style={{ flex: 1, alignItems: "center", gap: 6 }}
    >
      <TeamMark id={t.id} name={t.name} size={size} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 17, lineHeight: 18, color: colors.textPrimary, textAlign: "center", textTransform: "uppercase" }}>
        {t.name}
      </Text>
      {t.elo != null ? (
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {Math.round(t.elo)} Elo
        </Text>
      ) : null}
      {t.tag ? (
        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.07)" }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.8, color: colors.textSecondary, textTransform: "uppercase" }}>{t.tag}</Text>
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {side(home)}
      <View style={{ minWidth: 70, alignItems: "center" }}>{middle ?? <BigNumber value="VS" size={30} color={colors.textMuted} />}</View>
      {side(away)}
    </View>
  );
}

/** A pushed page's glass top bar, with Back. Content scrolls under it. */
export function PageTopBar({ title, subtitle, trailing, back = true }: { title: string; subtitle?: string; trailing?: React.ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<any>();
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + TOP_BAR, zIndex: 10 }}>
      {glassAvailable() ? (
        <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="rgba(10,15,10,0.4)" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,15,10,0.88)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderDefault }]} />
      )}
      <View style={{ position: "absolute", left: 6, right: 12, bottom: 6, height: 44, flexDirection: "row", alignItems: "center", gap: 4 }}>
        {back && nav.canGoBack() ? (
          <PressBounce
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => nav.goBack()}
            hitSlop={6}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon as={ChevronLeft} aria-hidden color={colors.textPrimary} size={26} />
          </PressBounce>
        ) : (
          <View style={{ width: 10 }} />
        )}
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: FONT.heading, fontSize: 21, color: colors.textPrimary, textTransform: "uppercase" }}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing}
      </View>
    </View>
  );
}

/**
 * A Stadium page: the backdrop, a scroll that runs under the glass top bar, and room at the bottom
 * for the floating tab bar and, when there is one, the docked action.
 */
export function StadiumPage({
  children,
  topBar,
  dock,
  scroll,
  contentStyle,
}: {
  children: React.ReactNode;
  topBar: React.ReactNode;
  dock?: React.ReactNode;
  scroll?: Omit<ScrollViewProps, "contentContainerStyle">;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop lines />
      <ScrollView
        {...scroll}
        contentContainerStyle={[
          { paddingTop: insets.top + TOP_BAR + 16, paddingBottom: (dock ? 96 : 28) + 12, paddingHorizontal: 16, gap: 18 },
          contentStyle,
        ]}
        scrollIndicatorInsets={{ top: TOP_BAR }}
      >
        {children}
      </ScrollView>
      {topBar}
      {dock ? <Dock>{dock}</Dock> : null}
    </View>
  );
}

/**
 * The docked action: the screen's lime button, floating just above the tab bar. Pushed pages end
 * above the floating bar already (their scene is padded), so it sits at the scene's bottom.
 */
export function Dock({ children }: { children: React.ReactNode }) {
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 10 }}>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,15,10,0.92)" }]}
      />
      <View style={{ gap: 8 }}>{children}</View>
    </View>
  );
}

/** Height a tab's first screen leaves for the floating bar. */
export function useFloatingBarSpace() {
  const insets = useSafeAreaInsets();
  return FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + insets.bottom;
}

/** A card with depth, the panel's look without its title. */
export function Card({ children, style, accent }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; accent?: boolean }) {
  return (
    <View
      style={[
        {
          padding: 16,
          borderRadius: 20,
          backgroundColor: colors.surfacePanel,
          borderWidth: 1,
          borderColor: accent ? colors.borderGreen : colors.borderDefault,
          shadowColor: "#000",
          shadowOpacity: 0.55,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 10 },
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export const text = StyleSheet.create({
  section: { fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, color: colors.textPrimary, textTransform: "uppercase" },
  body: { fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  strong: { fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 21, color: colors.textPrimary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
  rowTitle: { fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary },
  link: { fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textLink },
});

export function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/** An inline problem line: an icon plus words, in a live region that stays mounted. */
export function Problem({ title, detail }: { title?: string | null; detail?: string }) {
  return (
    <View accessibilityLiveRegion="polite" collapsable={false}>
      {title ? (
        <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,90,90,0.1)", borderWidth: 1, borderColor: "rgba(255,90,90,0.35)" }}>
          <Icon as={TriangleAlert} aria-hidden color={colors.alert} size={18} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[text.strong, { color: colors.alert }]}>{title}</Text>
            {detail ? <Text style={text.body}>{detail}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
