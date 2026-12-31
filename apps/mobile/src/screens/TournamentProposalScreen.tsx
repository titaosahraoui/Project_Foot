import { ApiProblem } from "@/components/auth";
import { ConfirmDialog, Fact, ScreenState } from "@/components/screen";
import { Button, CountdownBar, Dock, Entrance, Eyebrow, KindChip, Panel } from "@/components/stadium";
import { CITIES, tournamentActions, type RefuseTournamentProposalInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, MapPin, MessageSquare, Moon, Users } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { SectionHeading } from "../components/home";
import { OfferSchedule, showProposal, useHosting, useProposal } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { useCommandKeys } from "../lib/idempotency";
import { matchPlaceWords } from "../lib/match-page";
import { offerPrice, proposalCountdown, proposalStatus, proposedDaysWords } from "../lib/tournament-hosting";
import { datesWords, termsWords, tournamentDates } from "../lib/tournaments";
import { useNow } from "../lib/use-now";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "TournamentProposal">;

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/**
 * A Player's tournament while they and the Pitch Owner agree on it. First what they asked for, then
 * the offer: the Price, what it is for each place, and the time of every match. Confirm and open
 * entries is the page's lime button. Once confirmed, the tournament's own page takes over.
 */
export function TournamentProposalScreen({ route, navigation }: Props) {
  const { proposalId } = route.params;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isFocused = useIsFocused();
  const { keyFor, settle } = useCommandKeys();
  const [refreshing, setRefreshing] = React.useState(false);
  // The offer the dialog is about, so another one is never refused unseen.
  const [refusing, setRefusing] = React.useState<RefuseTournamentProposalInput | null>(null);

  const proposalQuery = useProposal(proposalId);
  const { data: proposal } = proposalQuery;
  const hostingQuery = useHosting();
  const now = useNow(proposal?.respondBy ?? undefined);

  const isConfirmed = proposal?.status === "CONFIRMED";
  React.useEffect(() => {
    if (isConfirmed && isFocused) navigation.replace("Tournament", { tournamentId: proposalId });
  }, [isConfirmed, isFocused, navigation, proposalId]);

  const refuse = useMutation({
    mutationFn: (input: RefuseTournamentProposalInput) => api.refuseTournamentProposal(proposalId, input, keyFor(input)),
    onSuccess: (saved) => {
      settle();
      showProposal(queryClient, saved);
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions("Done. You can propose another tournament.", { queue: true });
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(errorText(err), { queue: true });
      void proposalQuery.refetch();
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([proposalQuery.refetch(), hostingQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (proposalQuery.isPending || isConfirmed) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="loading" />
      </View>
    );
  }
  if (!proposal || proposal.status === "CONFIRMED") {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="error" onRetry={() => void refresh()} />
      </View>
    );
  }

  const { status, respondBy, offer, places } = proposal;
  const { word, kind, detail } = proposalStatus(proposal);
  const countdown = proposalCountdown(proposal, now);
  const hasTime = countdown !== null && countdown.remainingMs > 0;
  const actions = tournamentActions({ ...proposal, status }, user?.id ?? "");
  const asked = proposedDaysWords(proposal);
  const price = offer && offerPrice(offer, places);
  const isOffer = offer !== null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        className="bg-transparent flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 22 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        <Entrance index={0}>
          <Panel>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.6}
              style={{ fontFamily: FONT.heading, fontSize: 32, lineHeight: 35, textTransform: "uppercase", color: colors.textPrimary }}
            >
              {proposal.name}
            </Text>
            <KindChip kind={kind} word={word} size="large" />
            <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{detail}</Text>
            {countdown ? <CountdownBar {...countdown} /> : null}
          </Panel>
        </Entrance>

        <ApiProblem title={refuse.isError ? "Couldn't answer" : undefined} message={refuse.isError ? errorText(refuse.error) : undefined} />

        {price ? (
          <Entrance index={1}>
            <Panel>
              <View accessible accessibilityLabel={["Price", price.total, price.share].filter(Boolean).join(", ")} style={{ gap: 2 }}>
                <Eyebrow>Price</Eyebrow>
                <Text
                  maxFontSizeMultiplier={1.6}
                  style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 44, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
                >
                  {price.total}
                </Text>
                {price.share ? (
                  <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{price.share}</Text>
                ) : null}
              </View>
              <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
                You pay it to the Pitch Owner, whatever Teams enter. You set the Entry Fee and collect it from the Teams yourself.
              </Text>
            </Panel>
          </Entrance>
        ) : null}

        <Entrance index={2}>
          <Panel title={isOffer ? "The offer" : "What you asked for"}>
            <Fact icon={CalendarDays} label="Dates" value={offer ? datesWords(tournamentDates(offer.matches)) : asked.dates} />
            {isOffer ? null : <Fact icon={Moon} label="Evenings" value={asked.evenings} />}
            <Fact
              icon={Users}
              label="Format"
              value={offer ? termsWords({ ...proposal, durationMinutes: offer.durationMinutes }) : `${FORMAT_LABEL[proposal.format]} · ${places} places`}
            />
            {(offer?.pitches ?? [proposal.pitch]).map((pitch) => (
              <Fact key={pitch.id} icon={MapPin} label="Pitch" value={matchPlaceWords(pitch)} detail={CITIES[proposal.city].name} />
            ))}
            {!isOffer && proposal.message ? <Fact icon={MessageSquare} label="Your message" value={`“${proposal.message}”`} /> : null}
          </Panel>
        </Entrance>

        {offer ? (
          <View style={{ gap: 12 }}>
            <SectionHeading count={offer.matches.length}>Matches</SectionHeading>
            <OfferSchedule offer={offer} />
          </View>
        ) : null}
      </ScrollView>

      <Dock>
        {respondBy && hasTime && actions.has("confirm") ? (
          <Button
            variant="lime"
            label="Confirm and open entries"
            accessibilityHint="Asks for the Entry Fee and the prize first"
            disabled={refuse.isPending}
            onPress={() => navigation.navigate("OpenEntries", { proposalId, respondBy })}
          />
        ) : null}
        {respondBy && hasTime && actions.has("refuse") ? (
          <Button
            variant="outline"
            label={isOffer ? "Refuse" : "Take the proposal back"}
            busy={refuse.isPending}
            onPress={() => setRefusing({ respondBy })}
          />
        ) : null}
        {respondBy === null && hostingQuery.data?.refusal === null ? (
          <Button variant="lime" label="Propose another" onPress={() => navigation.replace("HostTournament")} />
        ) : null}
      </Dock>

      <ConfirmDialog
        open={refusing !== null}
        onOpenChange={(open) => {
          if (!open) setRefusing(null);
        }}
        title={isOffer ? "Refuse the offer?" : "Take the proposal back?"}
        description={`${isOffer ? "Its times are free again" : "The Pitch Owner can't answer it any more"}, and this can't be undone. You can propose another tournament.`}
        confirmLabel={isOffer ? "Refuse" : "Take it back"}
        onConfirm={() => refusing && refuse.mutate(refusing)}
      />
    </View>
  );
}
