import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { ChallengeSide } from "../../lib/challenge-words";

/** Received and Sent, each with its count. The list under it is the caller's. */
function ChallengeTabs({
  value,
  onChange,
  received,
  sent,
}: {
  value: ChallengeSide;
  onChange: (side: ChallengeSide) => void;
  received?: number;
  sent?: number;
}) {
  const label = (word: string, n?: number) => (n === undefined ? word : `${word}, ${n}`);
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as ChallengeSide)}>
      <TabsList className="h-auto min-h-12 w-full">
        <TabsTrigger value="received" className="min-h-11 flex-1">
          <Text>{label("Received", received)}</Text>
        </TabsTrigger>
        <TabsTrigger value="sent" className="min-h-11 flex-1">
          <Text>{label("Sent", sent)}</Text>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

export { ChallengeTabs };
