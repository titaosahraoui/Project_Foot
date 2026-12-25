/** PROTOTYPE (map #250, ticket #252). Which badge direction is showing. In memory only. */
import * as React from "react";
import { DIRECTIONS, type Direction } from "./art";

export type VariantKey = Direction | "0";
export const VARIANTS: { key: VariantKey; name: string; idea: string }[] = [
  ...DIRECTIONS,
  { key: "0", name: "Today's badge", idea: "The placeholder in the app now, for comparison." },
];

type Ctx = { variant: VariantKey; setVariant: (v: VariantKey) => void };
const VariantContext = React.createContext<Ctx>({ variant: "A", setVariant: () => undefined });

export function BadgeVariantProvider({ children }: { children: React.ReactNode }) {
  const [variant, setVariant] = React.useState<VariantKey>("A");
  const value = React.useMemo(() => ({ variant, setVariant }), [variant]);
  return <VariantContext.Provider value={value}>{children}</VariantContext.Provider>;
}

export const useBadgeVariant = () => React.useContext(VariantContext);
