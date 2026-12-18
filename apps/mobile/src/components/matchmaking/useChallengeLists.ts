import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";

/** One page of Received and one of Sent, for a Team or for all the viewer's Teams. */
export function useChallengeLists(opts: { teamId?: string; page?: { received: number; sent: number }; pageSize: number }) {
  const { teamId, pageSize } = opts;
  const page = opts.page ?? { received: 1, sent: 1 };
  const received = useQuery({
    queryKey: queryKeys.challengeInbox(teamId, { page: page.received, pageSize }),
    queryFn: () => api.getChallengeInbox({ teamId, page: page.received, pageSize }),
  });
  const sent = useQuery({
    queryKey: queryKeys.challengeOutbox(teamId, { page: page.sent, pageSize }),
    queryFn: () => api.getChallengeOutbox({ teamId, page: page.sent, pageSize }),
  });
  return { received, sent };
}
