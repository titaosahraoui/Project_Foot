import { Skeleton } from "@/components/ui/skeleton";
import { View } from "react-native";

/** Rows shaped like the Team list, while it loads. */
export function TeamListSkeleton() {
  return (
    <View className="gap-3">
      {[0, 1].map((i) => (
        <View key={i} className="flex-row items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <View className="flex-1 gap-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** The Team page's standing card and roster, while it loads. */
export function TeamDetailSkeleton() {
  return (
    <View className="gap-4">
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-12 w-full" />
      {[0, 1, 2].map((i) => (
        <View key={i} className="flex-row items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <View className="flex-1 gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </View>
        </View>
      ))}
    </View>
  );
}
