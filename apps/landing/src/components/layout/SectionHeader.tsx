import { Reveal } from "@/components/motion/Reveal";
import { SplitHeadline } from "@/components/motion/SplitHeadline";

type Props = { id: string; overline: string; headline: string; lead?: string };

/** The overline, heading and optional lead that open a page section. `id` labels the section. */
export function SectionHeader({ id, overline, headline, lead }: Props) {
  return (
    <header className="section-header">
      <Reveal as="p" className="overline">
        {overline}
      </Reveal>
      <SplitHeadline as="h2" id={id} className="display-section" text={headline} />
      {lead && (
        <Reveal as="p" className="lead" index={4}>
          {lead}
        </Reveal>
      )}
    </header>
  );
}
