import type * as React from "react";
import { Icon } from "@/components/ui/icon";
import { Button, Entrance, raisedSurface } from "@/components/stadium";
import { colors, stadium } from "@footconnect/ui";
import { Bell, CalendarPlus, Clock, PenLine, ShieldCheck, Swords, type LucideIcon } from "lucide-react-native";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import type { DeckCard, HomeAction } from "../../lib/home-actions";
import { FONT } from "../../theme/font-names";
import { SectionHeading } from "./SectionHeading";

const ACTION_ICON: Record<HomeAction["target"]["screen"], LucideIcon> = {
  ChallengeDetail: Swords,
  ChoosePitch: CalendarPlus,
  MatchDetail: PenLine,
  OutcomeReview: ShieldCheck,
  Notifications: Bell,
};

const GAP = 12;
const SIDE = 16;

/**
 * "Needs your action" as a deck of cards you swipe through. The first card the app knows holds the
 * screen's one lime button; a kind it doesn't know is a plain card that opens Notifications. With
 * nothing due, the deck holds "Find an opponent".
 */
function ActionDeck({
  cards,
  dueCount,
  onOpen,
  onFindOpponent,
}: {
  cards: readonly DeckCard[];
  dueCount: number;
  onOpen: (action: HomeAction) => void;
  onFindOpponent: () => void;
}) {
  const { width } = useWindowDimensions();
  // A card leaves the next one peeking in, so the deck reads as something to swipe.
  const cardWidth = cards.length > 1 ? Math.min(320, width - SIDE * 2 - 40) : width - SIDE * 2;
  return (
    <View style={{ gap: 10 }}>
      <SectionHeading count={dueCount > 0 ? dueCount : undefined}>Needs your action</SectionHeading>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + GAP}
        decelerationRate="fast"
        style={{ marginHorizontal: -SIDE }}
        contentContainerStyle={{ paddingHorizontal: SIDE, gap: GAP }}
      >
        {cards.map((card, i) => (
          <Entrance key={card.kind === "find-opponent" ? "find" : card.action.id} index={i}>
            <View style={{ width: cardWidth, flex: 1 }}>
              {card.kind === "find-opponent" ? (
                <FindOpponentCard onPress={onFindOpponent} />
              ) : (
                <ActionCard
                  action={card.action}
                  variant={card.kind === "unknown" ? "plain" : card.primary ? "lime" : "outline"}
                  position={`${i + 1} of ${cards.length}`}
                  onOpen={() => onOpen(card.action)}
                />
              )}
            </View>
          </Entrance>
        ))}
      </ScrollView>
    </View>
  );
}

function CardShell({ lit, children }: { lit: boolean; children: React.ReactNode }) {
  return (
    <View style={[raisedSurface, { flex: 1, minHeight: 210, padding: 16, gap: 12 }, lit && { borderColor: colors.borderGreen }]}>
      {children}
    </View>
  );
}

function IconTile({ icon, lit }: { icon: LucideIcon; lit: boolean }) {
  return (
    <View
      aria-hidden
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: lit ? stadium.fillChip : colors.surfaceContainerHighest,
      }}
    >
      <Icon as={icon} aria-hidden color={lit ? colors.brand : colors.textPrimary} size={18} />
    </View>
  );
}

function Title({ children }: { children: string }) {
  return (
    <Text numberOfLines={2} style={{ flex: 1, fontFamily: FONT.heading, fontSize: 22, lineHeight: 24, textTransform: "uppercase", color: colors.textPrimary }}>
      {children}
    </Text>
  );
}

function ActionCard({
  action,
  variant,
  position,
  onOpen,
}: {
  action: HomeAction;
  variant: "lime" | "outline" | "plain";
  position: string;
  onOpen: () => void;
}) {
  const lit = variant === "lime";
  const unknown = variant === "plain";
  // The words read as one item; the button is its own, so VoiceOver can reach it.
  const label = [action.verb, action.subject, action.team, action.due, position].filter(Boolean).join(", ");
  return (
    <CardShell lit={lit}>
      <View accessible accessibilityLabel={label} style={{ flex: 1, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconTile icon={ACTION_ICON[action.target.screen]} lit={lit} />
          <Title>{action.verb}</Title>
        </View>
        <View style={{ gap: 3 }}>
          {action.subject ? (
            <Text numberOfLines={3} style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
              {action.subject}
            </Text>
          ) : null}
          {action.team ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted }}>{action.team}</Text> : null}
          {action.due ? (
            <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
              <Icon as={Clock} aria-hidden color={colors.warning} size={13} />
              <Text style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.warning, fontVariant: ["tabular-nums"] }}>
                {action.due}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {unknown ? (
        <Button variant="outline" label="Open Notifications" icon={Bell} onPress={onOpen} />
      ) : (
        <Button variant={lit ? "lime" : "outline"} label={lit ? action.verb : "Open"} accessibilityLabel={action.verb} onPress={onOpen} />
      )}
    </CardShell>
  );
}

function FindOpponentCard({ onPress }: { onPress: () => void }) {
  return (
    <CardShell lit>
      <View
        accessible
        accessibilityLabel="Nothing due. Publish a window and challenge a Team close in level."
        style={{ flex: 1, gap: 10 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconTile icon={Swords} lit />
          <Title>Nothing due</Title>
        </View>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          Publish a window and challenge a Team close in level.
        </Text>
      </View>
      <Button variant="lime" label="Find an opponent" onPress={onPress} />
    </CardShell>
  );
}

export { ActionDeck };
