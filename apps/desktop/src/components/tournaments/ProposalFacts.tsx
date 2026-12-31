import type { TournamentProposal } from "@footconnect/shared";
import { TeamReliabilityBadge } from "@/components/teams/TeamReliabilityBadge";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDate } from "@/lib/formatTime";
import { proposalDays, proposalTerms } from "@/lib/tournamentProposals";
import { countOf, tournamentDates } from "@/lib/tournaments";
import { Facts, type Fact } from "./Facts";

/** Who wants to host the tournament and what they asked for, with the offer once there is one. */
export function ProposalFacts({ proposal, className }: { proposal: TournamentProposal; className?: string }) {
  const { host, team, pitch, message, offer } = proposal;
  return (
    <Facts
      className={className}
      items={[
        ["Host", host.displayName],
        [
          "Their Team",
          <span className="flex flex-wrap items-center gap-2">
            {team.name}
            <TeamReliabilityBadge summary={team.reliability} />
          </span>,
        ],
        ["Game", proposalTerms(proposal)],
        ["Pitch", pitch.name],
        ["Days", proposalDays(proposal)],
        ["Message", message],
        ...(offer ? offerFacts(offer) : []),
      ]}
    />
  );
}

function offerFacts({ priceAmountMinor, matches, pitches }: NonNullable<TournamentProposal["offer"]>): Fact[] {
  const { startAt, endAt } = tournamentDates(matches);
  return [
    ["Your Price", formatDzd(priceAmountMinor)],
    ["Your times", `${countOf(matches.length, "match", "matches")}, ${formatAlgiersDate(startAt)} to ${formatAlgiersDate(endAt)}, on ${pitches.map(({ name }) => name).join(", ")}`],
  ];
}
