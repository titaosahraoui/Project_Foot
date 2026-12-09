import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import type { MatchStatus } from "@footconnect/shared";
import { MatchLineups } from "@/components/matches/MatchLineups";
import { MatchResultSection } from "@/components/matches/MatchResultSection";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/formatMoney";
import { buildShareSummary, enumLabel, isForbiddenError } from "@/lib/matchPresentation";
import { queryKeys } from "@/lib/queryKeys";
import { useCopyFeedback } from "@/lib/useCopyFeedback";
import { cn } from "@/lib/utils";

const STATUS_TONE: Partial<Record<MatchStatus, string>> = {
  SCHEDULED: "border-success/30 bg-success/15 text-success",
  VERIFIED: "border-success/40 bg-success/20 text-success",
  CANCELLED: "border-destructive/30 bg-destructive/15 text-destructive",
  NO_SHOW: "border-warning/30 bg-warning/15 text-warning",
};

function statusLabel(status: MatchStatus) {
  return status === "SCHEDULED" ? "CONFIRMED FIXTURE" : status === "NO_SHOW" ? "NO-SHOW" : enumLabel(status);
}

function Notice({ title, body, tone }: { title: string; body: string; tone: "destructive" | "warning" }) {
  return (
    <div role="status" className={cn("rounded-xl border p-4", tone === "destructive" ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-warning/30 bg-warning/10 text-warning")}>
      <div className="text-base font-bold uppercase">{title}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{body}</div>
    </div>
  );
}

function TeamBlock({ name, elo, captain, align, tone, text }: { name: string; elo: number; captain: string; align: "start" | "end"; tone: string; text: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 text-center", align === "start" ? "md:items-start md:text-left" : "md:items-end md:text-right")}>
      <div className={cn("flex size-16 items-center justify-center rounded-full border-2 bg-secondary text-2xl font-bold", tone)}>{name.slice(0, 2).toUpperCase()}</div>
      <h2 className="mt-2 text-2xl leading-none font-extrabold md:text-3xl">{name.toUpperCase()}</h2>
      <div className={cn("font-mono text-xs font-bold", text)}>ELO {elo}</div>
      <div className="font-mono text-xs text-muted-foreground">
        Captain: <span className="text-foreground">{captain}</span>
      </div>
    </div>
  );
}

function Logistic({ label, value, sub, valueClass }: { label: string; value: string; sub: string; valueClass?: string }) {
  return (
    <div>
      <div className="text-muted-foreground uppercase">{label}</div>
      <div className={cn("mt-1 font-semibold", valueClass)}>{value}</div>
      <div className="text-[11px] text-muted-foreground uppercase">{sub}</div>
    </div>
  );
}

function BackToToday() {
  return (
    <Link to="/" className={buttonVariants()}>
      Back to Today
    </Link>
  );
}

/** One match fixture: the header, the hero and logistics, the three-party result and both lineups. */
export function MatchFixtureView() {
  const { id } = useParams({ from: "/_authenticated/matches/$id" });
  const copy = useCopyFeedback();

  const matchQuery = useQuery({ queryKey: queryKeys.match(id), queryFn: () => api.getMatch(id) });
  const lineupsQuery = useQuery({ queryKey: queryKeys.matchLineups(id), queryFn: () => api.getMatchLineups(id) });
  const match = matchQuery.data;

  if (matchQuery.isLoading) {
    return (
      <OwnerShell busy mainClassName="flex flex-col">
        <PageHeader title="Match Fixture" />
        <div className="flex flex-1 flex-col items-center justify-center gap-1 p-12 text-center">
          <h2 className="text-xl font-bold tracking-wide">LOADING MATCH FIXTURE…</h2>
          <p className="font-mono text-xs text-muted-foreground">Synchronizing tactical lineups and pitch booking details</p>
        </div>
      </OwnerShell>
    );
  }

  if (matchQuery.isError || !match) {
    const forbidden = isForbiddenError(matchQuery.error);
    return (
      <OwnerShell mainClassName="flex flex-col">
        <PageHeader title="Match Fixture" />
        <div className="flex flex-1 items-center justify-center p-6">
          <div role="alert" className="w-full max-w-lg space-y-4 rounded-2xl border border-destructive/30 bg-card p-8 text-center">
            <h2 className="text-2xl font-bold text-destructive">{forbidden ? "ACCESS RESTRICTED (403)" : "FIXTURE NOT FOUND"}</h2>
            <p className="text-sm text-muted-foreground">
              {forbidden
                ? "You do not have permission to view this fixture. Match fixtures are accessible only to participating Team Captains, players, the Pitch Owner, or Admins."
                : matchQuery.error instanceof Error
                  ? matchQuery.error.message
                  : "The requested fixture does not exist or could not be loaded."}
            </p>
            <div className="flex items-center justify-center gap-3">
              <Button variant="outline" onClick={() => void matchQuery.refetch()}>
                Retry
              </Button>
              <BackToToday />
            </div>
          </div>
        </div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <PageHeader title="Match Fixture" />
      <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-3">
        <div className="flex items-center gap-4">
          <Link to="/" className="text-xs font-bold text-muted-foreground uppercase transition-colors hover:text-primary">
            ← Back to Today
          </Link>
          <span className="font-mono text-xs text-muted-foreground uppercase">Match Fixture #{match.id.slice(0, 8)}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden rounded border border-border bg-secondary px-2.5 py-1 font-mono text-xs text-muted-foreground sm:inline">READ-ONLY INSPECTION</span>
          <Button variant="outline" onClick={() => void copy.copy(buildShareSummary(match))}>
            {copy.state === "copied" ? "COPIED!" : copy.state === "failed" ? "COPY FAILED" : "SHARE FIXTURE"}
          </Button>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6 md:p-8">
        {match.status === "CANCELLED" && (
          <Notice tone="destructive" title="This match was cancelled" body="The scheduled pitch booking slot has been released back into facility availability." />
        )}
        {match.status === "NO_SHOW" && (
          <Notice tone="warning" title="No-show recorded for this fixture" body="One or more participating teams failed to attend at kickoff time." />
        )}

        <section className="rounded-2xl border border-border bg-card p-6 md:p-8" aria-label="Fixture">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
            <span className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
              FootConnect sanctioned fixture <span className="text-muted-foreground">· Africa/Algiers local time</span>
            </span>
            <span className={cn("rounded-full border px-3 py-1 font-mono text-xs font-bold", STATUS_TONE[match.status] ?? "border-border bg-secondary text-muted-foreground")}>
              {statusLabel(match.status)}
            </span>
          </div>

          <div className="grid grid-cols-1 items-center gap-8 py-8 md:grid-cols-3">
            <TeamBlock name={match.homeTeam.name} elo={match.homeTeam.elo} captain={match.homeCaptain.displayName} align="start" tone="border-primary" text="text-primary" />
            <div className="flex flex-col items-center gap-2 text-center">
              <div className="rounded-full border border-border bg-secondary px-4 py-1.5 text-sm font-bold text-muted-foreground">VS</div>
              <div className="mt-1 text-3xl font-extrabold tracking-wider text-primary">{match.algiersKickoffLabel}</div>
              <div className="text-sm font-bold">{match.algiersDateLabel}</div>
              <div className="font-mono text-xs text-muted-foreground">Window: {match.algiersTimeRangeLabel}</div>
            </div>
            <TeamBlock name={match.awayTeam.name} elo={match.awayTeam.elo} captain={match.awayCaptain.displayName} align="end" tone="border-warning" text="text-warning" />
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-border pt-6 font-mono text-xs md:grid-cols-4">
            <Logistic label="Pitch" value={match.pitch.name} sub={match.pitch.city} />
            <Logistic label="Pitch Surface" value={enumLabel(match.pitch.surface)} sub={enumLabel(match.format)} />
            <Logistic label="Pitch Fee" value={formatDzd(match.priceAmountMinor)} sub={match.paymentStatus} valueClass="text-success" />
            <Logistic label="Pitch Owner" value={match.pitchOwner.displayName} sub="Verified Partner" />
          </div>
        </section>

        <MatchResultSection match={match} />
        <MatchLineups match={match} lineups={lineupsQuery.data} />
      </div>
    </OwnerShell>
  );
}
