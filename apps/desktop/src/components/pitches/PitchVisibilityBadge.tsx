import { getPitchVisibility, type PitchVisibilityState } from "@/lib/pitchVisibility";
import { cn } from "@/lib/utils";

const STYLES: Record<PitchVisibilityState, { badge: string; dot: string; text: string }> = {
  visible: { badge: "border-success/30 bg-success/15 text-success", dot: "bg-success", text: "text-success" },
  inactive: { badge: "border-border bg-muted text-muted-foreground", dot: "bg-muted-foreground", text: "text-muted-foreground" },
  "no-game-options": { badge: "border-warning/30 bg-warning/15 text-warning", dot: "bg-warning", text: "text-warning" },
};

type PitchVisibilityInput = Parameters<typeof getPitchVisibility>[0];

/** Whether Players can see and book the Pitch: active, with at least one active Game Option. */
export function PitchVisibilityBadge({ pitch }: { pitch: PitchVisibilityInput }) {
  const { state, label } = getPitchVisibility(pitch);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold tracking-wider uppercase",
        STYLES[state].badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", STYLES[state].dot)} aria-hidden="true" />
      {label}
    </span>
  );
}

/** The one-line reason behind the badge, for the Pitch cards. */
export function PitchVisibilityExplanation({ pitch }: { pitch: PitchVisibilityInput }) {
  const { state, explanation } = getPitchVisibility(pitch);
  return <p className={cn("font-mono text-[11px]", STYLES[state].text)}>{explanation}</p>;
}
