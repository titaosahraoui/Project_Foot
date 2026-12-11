import type { BookingDetailDto } from "@footconnect/shared";
import { Badge } from "@/components/ui/badge";
import { TeamReliabilityBadge } from "@/components/teams/TeamReliabilityBadge";

/** The two Teams with their reliability; the challenger is the Organizer's Team. */
export function BookingTeams({ booking }: { booking: BookingDetailDto }) {
  const teams = [
    { id: booking.challengerTeamId, name: booking.challengerTeam?.name ?? "Challenger Team", organizer: true },
    { id: booking.opponentTeamId, name: booking.opponentTeam?.name ?? "Opponent Team", organizer: false },
  ];
  return (
    <section aria-labelledby="booking-teams-heading" className="space-y-2">
      <h3 id="booking-teams-heading" className="text-sm font-semibold text-foreground">
        Teams
      </h3>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {teams.map((team) => (
          <li key={team.id} className="flex items-center justify-between gap-3 p-3">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium text-foreground">{team.name}</span>
              {team.organizer && <Badge variant="secondary">Organizer</Badge>}
            </span>
            <TeamReliabilityBadge teamId={team.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
