import { CircleCheck, CircleX, Clock, PenLine, ShieldCheck, TriangleAlert } from "lucide-react-native";
import * as React from "react";
import type { StatusKind } from "../../lib/status-words";
import { StatusChip, type ChipTone } from "@/components/stadium";

const CHIP: Record<StatusKind, { icon: React.ComponentProps<typeof StatusChip>["icon"]; tone: ChipTone }> = {
  waiting: { icon: Clock, tone: "warn" },
  confirmed: { icon: CircleCheck, tone: "good" },
  "score-due": { icon: PenLine, tone: "warn" },
  verified: { icon: ShieldCheck, tone: "good" },
  disputed: { icon: TriangleAlert, tone: "bad" },
  closed: { icon: CircleX, tone: "neutral" },
};

/** A status kind from `status-words` as a chip: its icon and tone, with the caller's word. */
export function KindChip({ kind, word, size }: { kind: StatusKind; word: string; size?: "small" | "large" }) {
  const { icon, tone } = CHIP[kind];
  return <StatusChip word={word} icon={icon} tone={tone} size={size} />;
}
