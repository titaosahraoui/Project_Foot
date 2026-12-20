import { Button } from "@/components/stadium";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

/** Previous, "2 of 5" and Next under a paged list. Renders nothing for a single page. */
function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <View className="flex-row items-center gap-3 pt-3">
      <Button variant="outline" label="Previous" style={{ flex: 1 }} disabled={page <= 1} onPress={() => onChange(page - 1)} />
      <Text className="text-muted-foreground text-sm tabular-nums">
        {page} of {pages}
      </Text>
      <Button variant="outline" label="Next" style={{ flex: 1 }} disabled={page >= pages} onPress={() => onChange(page + 1)} />
    </View>
  );
}

export { Pager };
