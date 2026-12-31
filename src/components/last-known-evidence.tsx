import type { ScoreResult } from "@/engine";
import { formatDate, getMessages, type Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";
import { SourceList } from "./source-list";
import { toSourceLinks } from "./view-model";

export function LastKnownEvidence({ locale, result, held }: { locale: Locale; result: Pick<ScoreResult, "expiredFields" | "lastKnown">; held: boolean }) {
  const w = dualWords(locale);
  const m = getMessages(locale);
  if (!result.expiredFields?.length) return null;
  const names: Record<string, string> = { revenueAccelerating: m.rules["revenue-acceleration"], revenueDeclining: m.company.inputs.revenueDeclining, epsBeat: m.company.inputs.epsBeat, guidanceRaised: m.company.inputs.guidanceRaised, guidanceCut: locale === "sk" ? "Znížený výhľad" : "Guidance cut", narrativeChanged: locale === "sk" ? "Zmena investičného príbehu firmy" : "Company narrative changed", productCatalyst: m.rules.catalyst, insiderOrInstitutionalBuying: m.company.inputs.insiderOrInstitutionalAccumulation };
  return <section className="co-card" aria-label={w.lastKnown} data-last-known="">
    <h2>{w.lastKnown}{held ? ` · ${m.portfolio.held}` : ""}</h2><p>{w.context}</p>
    <dl>{result.expiredFields.map((field) => {
      const fact = result.lastKnown?.[field];
      return <div key={field}><dt>{names[field] ?? field} · {w.overdue}</dt><dd>{fact ? <>{fact.value ? m.common.yes : m.common.no} · {w.verified}: {formatDate(locale, fact.verifiedAt)} · {w.basis}: {formatDate(locale, fact.basisDate)} · <SourceList locale={locale} items={toSourceLinks(locale, fact.sources)} /></> : w.missing}</dd></div>;
    })}</dl>
  </section>;
}
