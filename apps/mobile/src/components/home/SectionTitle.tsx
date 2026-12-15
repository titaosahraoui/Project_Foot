import { Text } from "@/components/ui/text";

/** A section's heading on Home. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-lg">
      {children}
    </Text>
  );
}

export { SectionTitle };
