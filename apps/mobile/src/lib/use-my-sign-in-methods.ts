import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { PASSWORD_ONLY } from "./my-sign-in-methods";
import { isGone } from "./notification-center";
import { queryKeys } from "./query-keys";

/** The Sign-in methods the signed-in Player has. An API from before them answers 404: a password only. */
export function useMySignInMethods() {
  return useQuery({
    queryKey: queryKeys.mySignInMethods,
    queryFn: () =>
      api.getMySignInMethods().catch((error: unknown) => {
        if (isGone(error)) return PASSWORD_ONLY;
        throw error;
      }),
    refetchOnMount: "always",
  });
}
