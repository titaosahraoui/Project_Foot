import { createElement, Fragment, type CSSProperties } from "react";
import { useReveal } from "./useReveal";

type Props = { as: "h1" | "h2"; id?: string; className?: string; text: string };

/**
 * A headline whose words rise into place one after another. The words stay ordinary inline text with
 * real spaces between them, so the heading reads and wraps exactly like an unsplit one.
 */
export function SplitHeadline({ as, id, className, text }: Props) {
  const { ref, revealed } = useReveal<HTMLHeadingElement>();
  const classes = ["split", revealed && "is-revealed", className].filter(Boolean).join(" ");
  const words = text.split(" ").filter(Boolean);

  return createElement(
    as,
    { ref, id, className: classes },
    words.map((word, index) => (
      <Fragment key={index}>
        {index > 0 && " "}
        <span className="split__word">
          <span className="split__inner" style={{ "--i": index } as CSSProperties}>
            {word}
          </span>
        </span>
      </Fragment>
    )),
  );
}
