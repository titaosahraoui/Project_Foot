/**
 * PROTOTYPE (Spec 16 map, "Directions for the shell and Home, tried on your iPhone").
 * Throwaway: lives only on the prototype/shell-home branch. Never merge.
 *
 * Three directions for the tab bar, the top bars and Home, plus today's app for comparison,
 * switchable from a floating pill in the app. The choice lives in memory only.
 */
import * as React from "react";

export const VARIANTS = [
  { key: "A", name: "Stadium" },
  { key: "B", name: "Club hub" },
  { key: "C", name: "Matchday board" },
  { key: "0", name: "Today's app" },
] as const;

export type VariantKey = (typeof VARIANTS)[number]["key"];

type Ctx = { variant: VariantKey; setVariant: (v: VariantKey) => void };

const VariantContext = React.createContext<Ctx>({ variant: "A", setVariant: () => undefined });

export function VariantProvider({ children }: { children: React.ReactNode }) {
  const [variant, setVariant] = React.useState<VariantKey>("A");
  const value = React.useMemo(() => ({ variant, setVariant }), [variant]);
  return <VariantContext.Provider value={value}>{children}</VariantContext.Provider>;
}

export function useShellVariant() {
  return React.useContext(VariantContext);
}

export function variantName(key: VariantKey): string {
  return VARIANTS.find((v) => v.key === key)?.name ?? key;
}

/** Direction A's tab bar floats over the screen, so screens other than Home pad their bottom by this. */
export const FLOATING_BAR_HEIGHT = 64;
export const FLOATING_BAR_GAP = 8;
