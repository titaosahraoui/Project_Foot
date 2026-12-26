import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { isGone } from "./notification-center";
import { queryKeys } from "./query-keys";

/** The cities a Player can choose now. An API from before cities answers 404, which isn't retried. */
export function useOpenCities(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.openCities,
    queryFn: () => api.getOpenCities(),
    enabled,
    retry: (failures, error) => failures < 2 && !isGone(error),
  });
}
