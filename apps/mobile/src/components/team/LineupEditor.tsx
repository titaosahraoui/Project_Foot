import { ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { FormatCode, PlayerCard, TeamLineupSlot } from "@footconnect/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { View } from "react-native";
import { api } from "../../lib/api";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { queryKeys } from "../../lib/query-keys";
import { FORMATION_CONFIGS, FormationBoard } from "./FormationBoard";
import { LineupPlayerList } from "./LineupPlayerList";

export interface LineupEditorProps {
  teamId: string;
  members: PlayerCard[];
  isCaptain: boolean;
}

const FORMATS: FormatCode[] = ["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"];

/** Where the lineup stands: what's missing before it can be saved, or that it's complete. */
function lineupProgress(filled: number, needed: number, hasGoalkeeper: boolean, rosterSize: number) {
  if (rosterSize < needed) {
    return { ready: false, text: `The Team has ${rosterSize} Players. This format needs ${needed}.` };
  }
  if (filled < needed) return { ready: false, text: `${filled} of ${needed} positions chosen.` };
  if (!hasGoalkeeper) return { ready: false, text: "Choose a goalkeeper." };
  return { ready: true, text: `All ${needed} positions chosen.` };
}

/**
 * The Team's default lineup for each format. The Captain taps a position to choose a Player;
 * everyone else sees the saved lineup.
 */
export function LineupEditor({ teamId, members, isCaptain }: LineupEditorProps) {
  const queryClient = useQueryClient();
  const [format, setFormat] = React.useState<FormatCode>("FIVE_A_SIDE");
  const [position, setPosition] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Map<string, string>>(new Map());
  const [saved, setSaved] = React.useState(false);

  const lineups = useQuery({
    queryKey: queryKeys.teamLineups(teamId),
    queryFn: () => api.getTeamLineups(teamId),
  });
  const savedLineup = lineups.data?.find((l) => l.format === format) ?? null;

  // Start from the saved lineup whenever the format or the saved lineup changes.
  React.useEffect(() => {
    setDraft(new Map((savedLineup?.slots ?? []).map((s) => [s.positionCode, s.userId])));
    setPosition(null);
    setSaved(false);
  }, [savedLineup, format]);

  const config = FORMATION_CONFIGS[format];
  const progress = lineupProgress(draft.size, config.playerCount, draft.has("GK"), members.length);

  const save = useMutation({
    mutationFn: () => {
      const slots: TeamLineupSlot[] = config.positions.flatMap((pos, idx) => {
        const userId = draft.get(pos.code);
        return userId ? [{ userId, positionCode: pos.code, sortOrder: idx }] : [];
      });
      return api.setTeamLineup(teamId, format, { formationCode: config.formationCode, slots });
    },
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.teamLineups(teamId) });
    },
  });

  const pick = (userId: string) => {
    if (!position) return;
    setDraft((old) => {
      const next = new Map(old);
      for (const [pos, id] of next) if (id === userId) next.delete(pos);
      next.set(position, userId);
      return next;
    });
    setPosition(null);
    setSaved(false);
  };
  const clear = () => {
    if (!position) return;
    setDraft((old) => {
      const next = new Map(old);
      next.delete(position);
      return next;
    });
    setSaved(false);
  };

  const positionConfig = config.positions.find((p) => p.code === position);

  return (
    <View className="gap-4">
      <Tabs value={format} onValueChange={(v) => setFormat(v as FormatCode)}>
        <TabsList className="h-auto min-h-12 w-full">
          {FORMATS.map((f) => (
            <TabsTrigger key={f} value={f} className="min-h-11 flex-1">
              <Text>{FORMAT_LABEL[f] ?? f}</Text>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Text className="text-text-secondary text-base">
        {isCaptain
          ? "Tap a position to choose a Player."
          : savedLineup
            ? `The Captain's ${config.formationCode} lineup.`
            : "No lineup for this format yet."}
      </Text>

      {lineups.isPending ? (
        <ScreenState state="loading" />
      ) : lineups.isError ? (
        <ScreenState state="error" onRetry={() => void lineups.refetch()} />
      ) : (
        <FormationBoard
          format={format}
          slots={[...draft.entries()].map(([positionCode, userId], sortOrder) => ({ positionCode, userId, sortOrder }))}
          members={members}
          selectedPositionCode={position}
          interactive={isCaptain}
          onSlotPress={(code) => setPosition((old) => (old === code ? null : code))}
        />
      )}

      {isCaptain && position && positionConfig ? (
        <LineupPlayerList
          positionLabel={`${positionConfig.label} (${positionConfig.code})`}
          members={members}
          slots={draft}
          positionCode={position}
          onPick={pick}
          onClear={clear}
        />
      ) : null}

      {isCaptain ? (
        <View className="gap-3">
          <View accessibilityLiveRegion="polite" collapsable={false} className="gap-3">
            <Text className="text-foreground text-base tabular-nums">{saved ? "Lineup saved." : progress.text}</Text>
            {save.isError ? (
              <Alert variant="destructive" icon={CircleAlert}>
                <AlertTitle>Couldn't save the lineup</AlertTitle>
                <AlertDescription>
                  {save.error instanceof Error && save.error.message
                    ? save.error.message
                    : "Check your connection and try again."}
                </AlertDescription>
              </Alert>
            ) : null}
          </View>
          <Button
            className="h-auto min-h-12 w-full"
            disabled={!progress.ready || save.isPending}
            onPress={() => save.mutate()}
          >
            <Text>{save.isPending ? "Saving…" : "Save lineup"}</Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
}
