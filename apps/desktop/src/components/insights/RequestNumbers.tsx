import type { ReactNode } from "react";
import type { Insights } from "@footconnect/shared";
import { formatDzd } from "@/lib/formatMoney";
import { answerTimeLabel } from "@/lib/insights";

function Row({ label, value, children }: { label: string; value: number; children?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium whitespace-nowrap text-foreground tabular-nums">
        {value}
        {children}
      </dd>
    </div>
  );
}

/** What became of the requests from the app, with what the expired ones were worth: the owner can act on that. */
export function RequestNumbers({ requests }: { requests: Insights["requests"] }) {
  const { received, confirmed, declined, expired, expiredAmountMinor, cancelledBeforeAnswer, medianAnswerMinutes } = requests;
  return (
    <section aria-labelledby="requests-heading" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 text-sm">
      <h2 id="requests-heading" className="text-base font-semibold text-foreground">
        Requests
      </h2>
      {received === 0 ? (
        <p className="text-muted-foreground">No Team asked for a time in this period.</p>
      ) : (
        <dl className="divide-y divide-border">
          <Row label="Received" value={received} />
          <Row label="Confirmed" value={confirmed} />
          <Row label="Declined" value={declined} />
          <Row label="Expired without an answer" value={expired}>
            {expired > 0 && <span className="block text-warning">worth {formatDzd(expiredAmountMinor)}</span>}
          </Row>
          {cancelledBeforeAnswer > 0 && <Row label="Cancelled by the Team before an answer" value={cancelledBeforeAnswer} />}
        </dl>
      )}
      {medianAnswerMinutes !== null && <p className="text-foreground">Usually answered in {answerTimeLabel(medianAnswerMinutes)}</p>}
      <p className="text-xs text-muted-foreground">Counted on the day they would be played.</p>
    </section>
  );
}
