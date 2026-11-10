type Props = { id: string; overline: string; headline: string; lead?: string };

/** The overline, heading and optional lead that open a page section. `id` labels the section. */
export function SectionHeader({ id, overline, headline, lead }: Props) {
  return (
    <header className="section-header">
      <p className="overline">{overline}</p>
      <h2 id={id} className="display-section">
        {headline}
      </h2>
      {lead && <p className="lead">{lead}</p>}
    </header>
  );
}
