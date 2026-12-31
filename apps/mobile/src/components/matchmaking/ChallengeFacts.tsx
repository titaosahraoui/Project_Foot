import { Fact } from "@/components/screen";
import { Panel } from "@/components/stadium";
import type { MatchChallengeSummary } from "@footconnect/shared";
import { Clock, MapPin, MessageSquare, Users } from "lucide-react-native";
import * as React from "react";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { agreedAreaWords } from "../../lib/place-words";
import { formatWhenRange } from "../../lib/time-words";

/** The challenge's facts, each with an icon: Kick-off, Format, the Area to book a Pitch in, and the challenger's message. */
function ChallengeFacts({ challenge, now }: { challenge: MatchChallengeSummary; now: Date }) {
  return (
    <Panel title="Facts">
      <Fact icon={Clock} label="Kick-off" value={formatWhenRange(challenge.startAt, challenge.endAt, now)} />
      <Fact icon={Users} label="Format" value={FORMAT_LABEL[challenge.format]} />
      <Fact icon={MapPin} label="Area" value={agreedAreaWords(challenge)} />
      {challenge.message ? (
        <Fact icon={MessageSquare} label={`Message from ${challenge.challengerTeam.name}`} value={`“${challenge.message}”`} />
      ) : null}
    </Panel>
  );
}

export { ChallengeFacts };
