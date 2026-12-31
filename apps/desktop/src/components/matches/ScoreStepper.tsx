import { Button } from "@/components/ui/button";

interface ScoreStepperProps {
  teamName: string;
  side: "HOME" | "AWAY";
  /** What is counted. */
  what?: "score" | "penalties";
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/** A 0–99 entry for a score or for penalties: minus, a number field and plus. */
export function ScoreStepper({ teamName, side, what = "score", value, disabled, onChange }: ScoreStepperProps) {
  const label = side === "HOME" ? "home" : "away";
  return (
    <div className="space-y-3 rounded-xl border border-border bg-background p-5">
      <div className="flex items-center justify-between">
        <span className="truncate text-sm font-bold uppercase">{teamName}</span>
        <span className="font-mono text-xs text-muted-foreground">{side}</span>
      </div>
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" size="lg" aria-label={`Decrease ${label} ${what}`} disabled={disabled || value <= 0} onClick={() => onChange(Math.max(0, value - 1))}>
          -
        </Button>
        <input
          type="number"
          min={0}
          max={99}
          value={value}
          aria-label={`${teamName} ${what}`}
          disabled={disabled}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            onChange(Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(99, parsed)));
          }}
          className="min-w-0 flex-1 rounded-xl border border-border-strong bg-card py-2 text-center text-3xl font-black text-primary focus:border-primary focus:outline-none"
        />
        <Button type="button" variant="outline" size="lg" aria-label={`Increase ${label} ${what}`} disabled={disabled || value >= 99} onClick={() => onChange(Math.min(99, value + 1))}>
          +
        </Button>
      </div>
    </div>
  );
}
