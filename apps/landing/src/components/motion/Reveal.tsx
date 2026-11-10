import { createElement, type CSSProperties, type ReactNode } from "react";
import { useReveal } from "./useReveal";

type Props = {
  as?: "div" | "p" | "li" | "ol";
  className?: string;
  /** Position in a group: each step delays the reveal by one stagger. */
  index?: number;
  children: ReactNode;
};

/** Content that appears when it scrolls into view. */
export function Reveal({ as = "div", className, index = 0, children }: Props) {
  const { ref, revealed } = useReveal<HTMLElement>();
  const classes = ["reveal", revealed && "is-revealed", className].filter(Boolean).join(" ");

  return createElement(
    as,
    { ref, className: classes, style: { "--i": index } as CSSProperties },
    children,
  );
}
