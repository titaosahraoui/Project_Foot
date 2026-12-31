import type { Tournament } from "@footconnect/shared";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const names = (teams: readonly { name: string }[]) => new Intl.ListFormat("en-GB").format(teams.map((team) => team.name));

/** Each group's table. The first two Teams go through to the knockout. */
export function TournamentGroups({ groups }: { groups: Tournament["groups"] }) {
  if (groups.length === 0) return <p className="text-sm text-muted-foreground">The draw puts the Teams in groups. Until then there are no tables.</p>;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        The first two of each group go through. Teams level on points are ranked by goal difference, then goals scored, then the matches between them.
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {groups.map(({ group, standings }) => {
          const byLot = standings.filter((row) => row.byLot).map((row) => row.team);
          return (
            <section key={group} aria-labelledby={`group-${group}`} className="flex min-w-0 flex-col gap-2">
              <h3 id={`group-${group}`} className="text-base font-semibold text-foreground">
                Group {group}
              </h3>
              <div className="rounded-lg border border-border bg-card">
                <Table aria-labelledby={`group-${group}`}>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8">
                        <span className="sr-only">Place</span>
                      </TableHead>
                      <TableHead>Team</TableHead>
                      {["Played", "Won", "Drawn", "Lost", "Goals", "Points"].map((label) => (
                        <TableHead key={label} className="text-right">
                          {label}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {standings.map(({ team, played, won, drawn, lost, goalsFor, goalsAgainst, points }, index) => (
                      // The line under the second place says where going through ends.
                      <TableRow key={team.id} className={cn("tabular-nums", index === 1 && "border-b-2 border-b-border-strong")}>
                        <TableCell className="text-muted-foreground">{index + 1}</TableCell>
                        <TableCell className={cn("whitespace-normal", index < 2 && "font-medium text-foreground")}>{team.name}</TableCell>
                        {[played, won, drawn, lost].map((value, column) => (
                          <TableCell key={column} className="text-right">
                            {value}
                          </TableCell>
                        ))}
                        <TableCell className="text-right">
                          {goalsFor}–{goalsAgainst}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-foreground">{points}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {byLot.length > 0 && <p className="text-sm text-muted-foreground">Nothing else separated {names(byLot)}, so FootConnect drew lots.</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
