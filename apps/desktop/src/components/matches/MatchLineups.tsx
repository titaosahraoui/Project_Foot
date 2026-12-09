import { useState } from "react";
import type { MatchDetail, MatchLineupSnapshot, MatchLineupsResponse } from "@footconnect/shared";
import { cn } from "@/lib/utils";

/** Both Teams' published starting lineups: a HOME/AWAY switcher, the formation board and roster cards. */
export function MatchLineups({ match, lineups }: { match: MatchDetail; lineups: MatchLineupsResponse | undefined }) {
  const [side, setSide] = useState<"HOME" | "AWAY">("HOME");
  const snapshot: MatchLineupSnapshot | null = (side === "HOME" ? lineups?.homeTeam?.current : lineups?.awayTeam?.current) ?? null;

  return (
    <section className="space-y-6 rounded-2xl border border-border bg-card p-6 md:p-8" aria-label="Team lineups">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">Tactical Team Lineups</span>
            {snapshot && <span className="rounded border border-success/20 bg-success/10 px-2 py-0.5 font-mono text-[10px] text-success">VERSION {snapshot.version}</span>}
          </div>
          <h2 className="mt-1 text-2xl font-bold">STARTING FORMATIONS & ROSTER</h2>
        </div>
        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background p-1 text-xs font-semibold" role="group" aria-label="Team">
          {(["HOME", "AWAY"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={cn("rounded-md px-4 py-2 transition-colors", side === s ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground")}
            >
              {s === "HOME" ? match.homeTeam.name : match.awayTeam.name}
            </button>
          ))}
        </div>
      </div>

      {snapshot ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-background p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-mono text-xs text-muted-foreground">
                TACTICAL SHAPE: <strong className="text-sm text-primary">{snapshot.formationCode}</strong>
              </span>
              <span className="font-mono text-xs text-muted-foreground">{snapshot.players.length} Assigned Starters</span>
            </div>
            <div className="relative flex h-80 w-full flex-col justify-between overflow-hidden rounded-xl border-2 border-border-strong bg-card p-6">
              <div className="pointer-events-none absolute inset-0" aria-hidden>
                <div className="absolute top-1/2 right-0 left-0 h-0.5 -translate-y-1/2 bg-border-strong" />
                <div className="absolute top-1/2 left-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border-strong" />
                <div className="absolute top-0 left-1/2 h-16 w-44 -translate-x-1/2 border-x border-b border-border" />
                <div className="absolute bottom-0 left-1/2 h-16 w-44 -translate-x-1/2 border-x border-t border-border" />
              </div>
              <div className="relative z-10 flex h-full w-full flex-wrap items-center justify-around gap-4">
                {snapshot.players.map((p) => (
                  <div key={p.id} className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-background/80 p-2">
                    <div className="flex size-10 items-center justify-center rounded-full border-2 border-primary text-xs font-bold text-primary">{p.positionCode}</div>
                    <span className="max-w-[90px] truncate text-xs font-bold">{p.displayName}</span>
                    <span className="font-mono text-[9px] text-muted-foreground uppercase">{p.primaryPosition || p.positionCode}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold tracking-wider text-muted-foreground uppercase">Published Starting Lineup</h3>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {snapshot.players.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3.5">
                  <div className="flex size-10 items-center justify-center rounded-lg border border-primary/40 text-sm font-bold text-primary">{p.positionCode}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{p.displayName}</div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">Position: {p.primaryPosition || p.positionCode}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong p-6 py-16 text-center">
          <h3 className="text-lg font-bold">NO LINEUP SUBMITTED YET</h3>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            The Team Captain has not yet published their tactical lineup snapshot for this fixture. Starting rosters can be updated until match kickoff.
          </p>
        </div>
      )}
    </section>
  );
}
