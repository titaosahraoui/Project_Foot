import { Check, CircleCheck, CircleSlash, Clock, DoorOpen, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PHASE_LABELS, type TournamentPhase } from "@/lib/tournaments";
import { cn } from "@/lib/utils";

const PHASES: Record<TournamentPhase, { className: string; icon: LucideIcon }> = {
  open: { className: "border-info/40 bg-info/10 text-info", icon: DoorOpen },
  draw: { className: "border-warning/40 bg-warning/10 text-warning", icon: Clock },
  drawn: { className: "border-success/40 bg-success/10 text-success", icon: Check },
  finished: { className: "border-border text-muted-foreground", icon: CircleCheck },
  cancelled: { className: "border-border text-muted-foreground", icon: CircleSlash },
};

/** Where a tournament stands: always a word, a colour and an icon. */
export function TournamentPhaseBadge({ phase }: { phase: TournamentPhase }) {
  const { className, icon: Icon } = PHASES[phase];
  return (
    <Badge variant="outline" className={cn("gap-1", className)}>
      <Icon aria-hidden />
      {PHASE_LABELS[phase]}
    </Badge>
  );
}
