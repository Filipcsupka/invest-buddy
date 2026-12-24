import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { IntentLink } from "@/components/kit/intent-link";
import { AreaSample, isSampleArea, sampleAreaNote, type TierChip } from "@/components/preview/area-samples";
import { ChipTag } from "@/components/welcome/chip";
import { Checklist, RecordSample, ScannerSample, UniverseGlance } from "@/components/welcome/story-visuals";
import { fill, getMessages, type Locale } from "@/i18n";
import { getIdentityMessages } from "@/i18n/identity-messages";
import { pageMetadata } from "@/i18n/metadata";
import { PASSIVE_PRICE, PLUS_PRICE, formatEur } from "@/app/[locale]/pricing/plans";
import { resolveLocale, type LocaleParams } from "../../locale";
import { requestStarted } from "@/app/request-time";
import { areaAccess } from "@/viewer/area-access";
import { lockedArea, type LockedArea } from "./areas";
import styles from "./plus-preview.module.css";

type Props = LocaleParams & { searchParams?: Promise<Record<string, string | string[] | undefined>> };

function sampleView(locale: Locale, key: LockedArea["key"] | undefined, tier: TierChip): { id: string; note?: string; view: ReactNode } {
  if (isSampleArea(key)) return { id: key, note: sampleAreaNote(locale, key), view: <AreaSample locale={locale} area={key} tier={tier} /> };
  if (key === "company") return { id: key, view: <Checklist locale={locale} /> };
  if (key === "heatmap") return { id: key, view: <UniverseGlance locale={locale} /> };
  if (key === "track-record") return { id: key, view: <RecordSample locale={locale} /> };
  return { id: key === "scanner" ? key : "stocks", view: <ScannerSample locale={locale} /> };
}

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = getIdentityMessages(locale).plusPage;
  return { ...pageMetadata(locale, "/plus-preview", t.title, t.body), robots: { index: false, follow: false } };
}

export default async function PlusPreview({ params, searchParams }: Props) {
  await requestStarted();
  const locale = await resolveLocale(params);
  const query = (await searchParams) ?? {};
  const id = getIdentityMessages(locale);
  const t = id.plusPage;
  const page = Array.isArray(query.page) ? query.page[0] : query.page;
  if (page && areaAccess(page) === "closed") notFound();
  const area = lockedArea(locale, page);
  const plan = area?.plan ?? "plus";
  const ownerOnly = getMessages(locale).nav.ownerOnly;
  const title = plan === "owner" ? ownerOnly : plan === "free" ? t.titleFree : plan === "passive" ? t.titlePassive : t.title;
  const chipLabel = plan === "owner" ? ownerOnly : plan === "free" ? id.freeAccount : plan === "passive" ? id.plan.passive : id.plus;
  const price = plan === "owner" ? t.ownerNote : plan === "free" ? null : fill(t.price, { price: formatEur(locale, (plan === "passive" ? PASSIVE_PRICE : PLUS_PRICE).monthlyEur) });
  const next = encodeURIComponent(plan === "owner" && area ? `/${locale}/${area.key}` : `/${locale}/plus-preview${area ? `?page=${area.key}` : ""}`);
  const tier: TierChip = { chip: plan === "free" ? "free" : "plus", label: chipLabel };
  const sample = plan === "owner" ? null : sampleView(locale, area?.key, tier);
  return <article className={`frame page ${styles.page}`}>
    <section className={`kit-card ${styles.head}`}>
      <h1 className="title">{title}</h1>
      {area && <h2 className={styles.area}>{area.name}<ChipTag chip={tier.chip} label={tier.label} /></h2>}
      <p>{area?.description ?? t.body}</p>
      {price && <p>{price}</p>}
      <div className="actions">
        {plan !== "owner" && <IntentLink className="button cta" href={`/${locale}/sign-in?next=${next}`}>{t.create}</IntentLink>}
        <IntentLink className="button secondary" href={`/${locale}/sign-in?next=${next}&mode=sign-in`}>{t.signIn}</IntentLink>
      </div>
    </section>
    {sample && <section className={styles.sample} aria-label={t.sample} data-sample={sample.id}>
      <p className={styles.sampleNote}><span className="stamp">{t.sample}</span>{sample.note ?? t.sampleNote}</p>
      {sample.view}
    </section>}
  </article>;
}
