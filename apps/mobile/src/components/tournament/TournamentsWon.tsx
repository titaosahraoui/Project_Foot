import { PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Trophy } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";
import { FONT } from "../../theme/font-names";

/** "Winner, Hydra Ramadan Cup 2027": a line on the Team page for each tournament the Team has won. */
export function TournamentsWon({ teamId, onOpen }: { teamId: string; onOpen: (tournamentId: string) => void }) {
  const { data } = useQuery({ queryKey: queryKeys.tournamentsWon(teamId), queryFn: () => api.listTournamentsWon(teamId) });
  if (!data?.length) return null;
  return (
    <View>
      {data.map(({ id, name }) => (
        <PressBounce
          key={id}
          role="button"
          accessibilityLabel={`Winner, ${name}`}
          accessibilityHint="Opens the tournament"
          onPress={() => onOpen(id)}
          scaleTo={0.98}
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}
        >
          <Icon as={Trophy} aria-hidden color={colors.textPrimary} size={20} />
          <Text style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{`Winner, ${name}`}</Text>
          <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
        </PressBounce>
      ))}
    </View>
  );
}
