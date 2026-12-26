import { Skeleton } from "@/components/stadium/motion";
import { View } from "react-native";

/** The identity block and player card, while the profile loads. */
export function ProfileSkeleton() {
  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-4">
        <Skeleton className="size-16 rounded-full" />
        <View className="flex-1 gap-2">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-4 w-2/5" />
        </View>
      </View>
      <Skeleton className="h-40 w-full rounded-xl" />
    </View>
  );
}
