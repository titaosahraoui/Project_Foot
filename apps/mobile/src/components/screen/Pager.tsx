import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

/** Previous, "2 of 5" and Next under a paged list. Renders nothing for a single page. */
function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <View className="flex-row items-center gap-3 pt-3">
      <Button variant="outline" className="h-auto min-h-11 flex-1" disabled={page <= 1} onPress={() => onChange(page - 1)}>
        <Text>Previous</Text>
      </Button>
      <Text className="text-muted-foreground text-sm tabular-nums">
        {page} of {pages}
      </Text>
      <Button variant="outline" className="h-auto min-h-11 flex-1" disabled={page >= pages} onPress={() => onChange(page + 1)}>
        <Text>Next</Text>
      </Button>
    </View>
  );
}

export { Pager };
