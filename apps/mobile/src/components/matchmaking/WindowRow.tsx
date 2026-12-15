import { ListRow } from "@/components/screen";
import type { TeamAvailability } from "@footconnect/shared";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatWhenRange } from "../../lib/time-words";
import { windowStatusWords } from "../../lib/window-list";

/**
 * One availability window: its time as the title, then its Format and how many opponents it has.
 * Only a past window shows a status; an open window's state is that it's listed first.
 */
function WindowRow({
  window,
  now,
  opponentCount,
  past,
  onPress,
}: {
  window: TeamAvailability;
  now: Date;
  opponentCount?: number;
  past?: boolean;
  onPress?: () => void;
}) {
  const meta = [FORMAT_LABEL[window.format]];
  if (opponentCount !== undefined) meta.push(`${opponentCount} ${opponentCount === 1 ? "opponent" : "opponents"}`);
  const status = past ? windowStatusWords(window.status) : undefined;
  return (
    <ListRow
      title={formatWhenRange(window.startAt, window.endAt, now)}
      meta={meta}
      status={status ? { kind: status.kind, label: status.label } : undefined}
      onPress={onPress}
    />
  );
}

export { WindowRow };
