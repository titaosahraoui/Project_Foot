import { Button, StatusChip } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import type { MatchReplyAnswer, PlayerCard } from "@footconnect/shared";
import { Check, CircleDashed, UserRoundX } from "lucide-react-native";
import * as React from "react";
import { Pressable, View } from "react-native";
import { appearancesWords } from "../../lib/lineup-words";
import { byReply, replyWord, type AnswersByPlayer } from "../../lib/match-replies";
import { isCaptainMember } from "../../lib/team-summary";
import { PlayerAvatar } from "./PlayerAvatar";

function ReplyChip({ answer }: { answer: MatchReplyAnswer | null }) {
  return (
    <StatusChip
      word={replyWord(answer)}
      icon={answer === "IN" ? Check : answer === "OUT" ? UserRoundX : CircleDashed}
      tone={answer === "IN" ? "good" : answer === "OUT" ? "warn" : "neutral"}
    />
  );
}

/**
 * The Players to choose from for one position. Each row is one button. A Player already in
 * another position says so, and choosing them moves them here. With Replies, each shows theirs:
 * In first, Out last.
 */
function LineupPlayerList({
  positionLabel,
  members,
  answers,
  slots,
  positionCode,
  onPick,
  onClear,
}: {
  positionLabel: string;
  members: readonly PlayerCard[];
  answers: AnswersByPlayer;
  /** positionCode → userId, for the lineup being edited. */
  slots: ReadonlyMap<string, string>;
  positionCode: string;
  onPick: (userId: string) => void;
  onClear: () => void;
}) {
  const where = new Map([...slots.entries()].map(([pos, userId]) => [userId, pos]));
  const hereUserId = slots.get(positionCode);
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-3">
        <Text accessibilityRole="header" className="font-sans-semibold text-foreground flex-1 text-base">
          {positionLabel}
        </Text>
        {hereUserId ? (
          <Button variant="plain" label="Clear position" onPress={onClear} />
        ) : null}
      </View>
      {byReply(members, answers).map((m, i) => {
        const at = where.get(m.userId);
        const here = at === positionCode;
        const answer = answers?.get(m.userId) ?? null;
        const meta = [
          isCaptainMember(m) ? "Captain" : undefined,
          m.primaryPosition ?? undefined,
          appearancesWords(m.verifiedAppearances),
          at && !here ? `Now at ${at}` : undefined,
        ].filter((part): part is string => Boolean(part));
        return (
          <React.Fragment key={m.userId}>
            {i > 0 ? <Separator /> : null}
            <Pressable
              onPress={() => onPick(m.userId)}
              accessibilityRole="radio"
              accessibilityState={{ checked: here }}
              accessibilityLabel={[m.displayName, ...(answers ? [replyWord(answer)] : []), ...meta].join(", ")}
              className="min-h-14 flex-row items-center gap-3 py-2 active:opacity-70"
            >
              <PlayerAvatar name={m.displayName} uri={m.avatarUrl} />
              <View className="flex-1 gap-0.5">
                <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
                  <Text className="font-sans-medium text-foreground text-base">{m.displayName}</Text>
                  {answers ? <ReplyChip answer={answer} /> : null}
                </View>
                <Text className="text-muted-foreground text-sm tabular-nums">{meta.join(" · ")}</Text>
              </View>
              {here ? <Icon as={Check} aria-hidden className="text-primary size-5" /> : null}
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

export { LineupPlayerList };
