import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { apiStatusLine, type ApiStatusTone } from "@/lib/apiStatus";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

const DOT: Record<ApiStatusTone, string> = {
  pending: "bg-muted-foreground",
  ok: "bg-success",
  warning: "bg-warning",
  error: "bg-destructive",
};

/** One line saying whether the server answers. Shown on the sign-in screen. */
export function ApiStatus() {
  const { data, isError } = useQuery({
    queryKey: queryKeys.health(),
    queryFn: () => api.health(),
    retry: false,
  });
  const { label, tone } = apiStatusLine(data, isError);

  return (
    <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span aria-hidden className={cn("size-2 rounded-full", DOT[tone])} />
      {label}
    </p>
  );
}
