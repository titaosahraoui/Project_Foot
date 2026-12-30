import { ConfirmDialog, CopyStatusLine, ScreenState } from "@/components/screen";
import { Button } from "@/components/stadium";
import { formatTeamCode, type TeamDetail } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useFocusEffect } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Share2 } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";
import { shareableLink, shareWords } from "../../lib/team-link";
import { formatExpiry } from "../../lib/time-words";
import { useCopyAndShare } from "../../lib/use-copy-and-share";
import { useNow } from "../../lib/use-now";
import { FONT } from "../../theme/font-names";
import { QrCode } from "./QrCode";

const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL;

/**
 * The Team link, for the Captain: its QR code, its code, Share link, Copy and New link. A build with
 * no site address has only the code. `lime` while it is the page's main action.
 */
export function InviteTeam({ team, lime = false }: { team: Pick<TeamDetail, "id" | "name">; lime?: boolean }) {
  const queryClient = useQueryClient();
  const [askNew, setAskNew] = React.useState(false);
  const queryKey = queryKeys.teamLink(team.id);
  // Makes a link only when the Team has none, or it has expired.
  const link = useQuery({ queryKey, queryFn: () => api.createTeamLink(team.id) });

  const noun = shareableLink(SITE_URL, "") ? "link" : "code";
  const { status, say, copy, share } = useCopyAndShare(noun);

  const renew = useMutation({
    mutationFn: () => api.resetTeamLink(team.id),
    onSuccess: async (fresh) => {
      // An answer still on its way may hold the old link.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, fresh);
      say(`New ${noun} ready. The old one no longer works.`);
    },
    onError: () => {
      say(`Couldn't make a new ${noun}. Check your connection and try again.`, true);
      // It may have worked with only the answer lost, and then the one shown is dead.
      void queryClient.resetQueries({ queryKey });
    },
  });

  // The tab stays mounted, and the link may have been replaced on another phone, or have expired.
  useFocusEffect(
    React.useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.teamLink(team.id) });
    }, [queryClient, team.id]),
  );
  const now = useNow(link.data?.expiresAt);
  const isExpired = link.data !== undefined && Date.parse(link.data.expiresAt) <= now.getTime();
  const { refetch } = link;
  React.useEffect(() => {
    if (isExpired) void refetch();
  }, [isExpired, refetch]);

  if (link.isPending || (isExpired && link.isFetching)) return <ScreenState state="loading" />;
  if (!link.data || (isExpired && link.isError)) return <ScreenState state="error" onRetry={() => void link.refetch()} />;

  const { code, expiresAt } = link.data;
  const url = shareableLink(SITE_URL, code);
  const shown = formatTeamCode(code);
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
        Anyone with this {noun} can join.{"\n"}
        {formatExpiry(expiresAt, now)}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
        {url ? <QrCode text={url} label="QR code of the Team link" /> : null}
        <Text
          accessibilityLabel={`Team code: ${code.split("").join(" ")}`}
          style={{ fontFamily: FONT.heading, fontSize: 34, letterSpacing: 1.5, color: colors.textPrimary }}
        >
          {shown}
        </Text>
      </View>
      <Button
        variant={lime ? "lime" : "outline"}
        label={`Share ${noun}`}
        icon={Share2}
        disabled={renew.isPending}
        onPress={() => void share(shareWords(team.name, code, SITE_URL))}
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button
          variant="plain"
          label="Copy"
          accessibilityLabel={`Copy the Team ${noun}`}
          disabled={renew.isPending}
          onPress={() => void copy(url ?? shown)}
          style={{ flex: 1 }}
        />
        <Button variant="plain" label={`New ${noun}`} busy={renew.isPending} onPress={() => setAskNew(true)} style={{ flex: 1 }} />
      </View>
      <CopyStatusLine status={status} />
      <ConfirmDialog
        open={askNew}
        onOpenChange={setAskNew}
        title={`Make a new ${noun}?`}
        description="The one you shared stops working at once."
        confirmLabel={`New ${noun}`}
        onConfirm={() => renew.mutate()}
      />
    </View>
  );
}
