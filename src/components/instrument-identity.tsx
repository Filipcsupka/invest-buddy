"use client";

import { identityText, type InstrumentIdentity } from "@/db/instrument-identities";
import type { Locale } from "@/i18n";

export function InstrumentIdentityLine({ identity, locale, compact = false, copy = true }: { identity: InstrumentIdentity | null | undefined; locale: Locale; compact?: boolean; copy?: boolean }) {
  if (!identity) return null;
  const hint = identity.isin ? locale === "sk" ? "U brokera vyhľadávajte podľa ISIN" : "Search your broker by ISIN" : null;
  return <span className="instrument-identity" title={compact ? `${identityText(identity, locale)}${hint ? ` · ${hint}` : ""}` : undefined}>
    <span>{identityText(identity, locale)}</span>{" "}
    {copy && identity.isin ? <button type="button" className="instrument-identity-copy" aria-label={locale === "sk" ? `Kopírovať ISIN ${identity.isin}` : `Copy ISIN ${identity.isin}`} onClick={() => void navigator.clipboard.writeText(identity.isin!)}>{locale === "sk" ? "Kopírovať ISIN" : "Copy ISIN"}</button> : null}
    {!compact && hint && <span className="instrument-identity-hint">{hint}</span>}
  </span>;
}
