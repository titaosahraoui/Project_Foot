import "@/styles/join.css";

import { useState } from "react";
import { PlayerCta } from "@/components/cta/PlayerCta";
import { useI18n } from "@/i18n";
import { useHash } from "@/lib/router";
import { formatTeamCode, openAppUrl, teamCodeFromHash } from "@/lib/teamCode";

/** Where a Team link leads: it shows the Team code and opens the app. The code never leaves the browser. */
export function JoinPage() {
  const { t } = useI18n();
  const copy = t.join;

  return (
    <main id="main" className="page join container">
      <h1 className="display-section">{copy.headline}</h1>
      <Invitation />
      <section className="join__section">
        <h2 className="display-pull">{copy.noApp.title}</h2>
        <PlayerCta />
        <p>{copy.noApp.afterSigningUp}</p>
      </section>
    </main>
  );
}

function Invitation() {
  const { t } = useI18n();
  const copy = t.join;
  const hash = useHash();

  // The prerendered page, which can't know the code. Without JavaScript it stays like this.
  if (hash === null) {
    return (
      <div className="join__invitation">
        <noscript>
          <p className="lead">{copy.withoutJavaScript}</p>
        </noscript>
      </div>
    );
  }

  const code = teamCodeFromHash(hash);
  if (!code) {
    return (
      <div className="join__invitation">
        <h2 className="display-pull">{copy.withoutCode.title}</h2>
        <p className="lead">{copy.withoutCode.body}</p>
      </div>
    );
  }

  return (
    <div className="join__invitation">
      <p className="lead">{copy.lead}</p>
      <TeamCode key={code} code={formatTeamCode(code)} />
      <a className="button button--brand" href={openAppUrl(code)}>
        {copy.open}
      </a>
    </div>
  );
}

function TeamCode({ code }: { code: string }) {
  const { t } = useI18n();
  const copy = t.join;
  const [result, setResult] = useState<"copied" | "copyFailed" | null>(null);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setResult("copied");
    } catch {
      // Some browsers inside chat apps refuse it.
      setResult("copyFailed");
    }
  }

  return (
    <div>
      <p className="overline">{copy.codeLabel}</p>
      <div className="join__code-row">
        <p className="join__code">{code}</p>
        <button className="button button--outline" type="button" onClick={handleCopy}>
          {copy.copy}
        </button>
      </div>
      <p className="join__copy-result" role="status">
        {result && copy[result]}
      </p>
    </div>
  );
}
