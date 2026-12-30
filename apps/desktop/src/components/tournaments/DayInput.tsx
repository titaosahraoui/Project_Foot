import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

/** A day as YYYY-MM-DD, or empty. Without a latest day, Chromium takes years of up to six digits, which no date here can hold. */
export function DayInput({ onChange, ...props }: Omit<ComponentProps<typeof Input>, "type" | "max" | "onChange"> & { onChange: (day: string) => void }) {
  return <Input {...props} type="date" max="9999-12-31" onChange={(e) => onChange(e.target.value)} />;
}
