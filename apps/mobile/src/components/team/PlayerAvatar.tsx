import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0]![0]! + parts[parts.length - 1]![0]! : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** A Player's or Team's picture, or their initials. Decorative: the row around it names them. */
function PlayerAvatar({ name, uri, className }: { name: string; uri?: string | null; className?: string }) {
  return (
    <Avatar alt="" aria-hidden className={cn("size-10", className)}>
      {uri ? <AvatarImage source={{ uri }} /> : null}
      <AvatarFallback>
        <Text className="font-sans-semibold text-foreground text-sm">{initials(name)}</Text>
      </AvatarFallback>
    </Avatar>
  );
}

export { PlayerAvatar };
