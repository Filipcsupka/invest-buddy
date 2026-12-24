import { IntentLink } from "@/components/kit/intent-link";
import type { ReactNode } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthDialogLink } from "@/components/auth/auth-dialog";
import { Disclaimer } from "@/components/disclaimer";
import { fill, getMessages, type Locale } from "@/i18n";
import { getPathMessages } from "@/i18n/path-messages";
import { getPricingMessages } from "@/i18n/pricing-messages";
import { getWelcomeMessages } from "@/i18n/welcome-messages";
import { getWelcomeStoryMessages } from "@/i18n/welcome-messages-story";
import { PASSIVE_PRICE, PLUS_PRICE, formatEur } from "@/app/[locale]/pricing/plans";
import { G } from "./glyphs";
import { ScoreStory } from "./sections";
import { SecFacts } from "./sec-facts";
import { RecordSample } from "./story-visuals";
import { SignedInSwap } from "./signed-in-swap";
import { StickyCta } from "./sticky-cta";
import { DeferredWelcomeMotion } from "./deferred-welcome-motion";
import w from "./welcome.module.css";
import s from "./story.module.css";

/*
 * The Welcome story: everything below the hero, in the order of the owner brief (2026-11-10). One server component tree, no store, no
 * request API, so the page HTML stays the same for every visitor. Sample figures come from the invented sample universe and say so; the
 * one real block (SEC filings) is labelled real and carries its source and access date.
 */

function Head({ id, title, lede, aside }: { id: string; title: string; lede?: string; aside?: ReactNode }) {
  return (
    <header className={w.head}>
      <div>
        <h2 id={id} className={w.h2}>{title}</h2>
        {lede ? <p className={w.lede}>{lede}</p> : null}
      </div>
      {aside}
    </header>
  );
}

/* ---------- 5. On the record ---------- */

function OnRecord({ locale }: { locale: Locale }) {
  const t = getWelcomeStoryMessages(locale).open;
  return (
    <section className={`frame ${w.section}`} aria-labelledby="record-title">
      <Head id="record-title" title={t.title} lede={t.lede} />
      <RecordSample locale={locale} />
      <div className={`kit-card ${s.sources}`}>
        <h3 className={s.h3} id="sources-title">{t.sourcesTitle}</h3>
        <table className={s.sourceTable} aria-labelledby="sources-title">
          <thead>
            <tr><th scope="col">{t.colSource}</th><th scope="col">{t.colUse}</th><th scope="col">{t.colStatus}</th></tr>
          </thead>
          <tbody>
            {t.sources.map((src) => (
              <tr key={src.name}>
                <th scope="row">{src.name}</th>
                <td>{src.use}</td>
                <td><span className={s.sourceStatus} data-ok={src.ok ? "" : undefined}>{src.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- 6. Plans ---------- */

const PLAN_PRICES_BY_PATH = { overview: null, passive: PASSIVE_PRICE, active: PLUS_PRICE } as const;

function Plans({ locale }: { locale: Locale }) {
  const t = getWelcomeStoryMessages(locale).plans;
  const status = getWelcomeMessages(locale).tiers.plusStatus;
  const pm = getPricingMessages(locale).plans;
  const paths = getPathMessages(locale).paths;
  return (
    <section className={`frame ${w.section}`} aria-labelledby="plans-title" id="plans">
      <Head id="plans-title" title={t.title} lede={t.lede} aside={<IntentLink className="arrow-link" href={`/${locale}/pricing`}>{t.compare}<G g="arrow" /></IntentLink>} />
      <ul className={s.planLines}>
        {(["overview", "passive", "active"] as const).map((id) => {
          const path = paths[id];
          const price = PLAN_PRICES_BY_PATH[id];
          return (
            <li key={id} data-plan={id}>
              <h3 className={s.planName}>{path.plan}<span>{path.name}</span></h3>
              <p className={s.planBody}>{path.body}</p>
              {price ? (
                <p className={s.planPrice}>
                  <span className="num">{fill(pm.monthly, { price: formatEur(locale, price.monthlyEur) })}</span>
                  <span className="num">{fill(pm.yearly, { price: formatEur(locale, price.yearlyEur) })}</span>
                  <small>{pm.planned}. {pm.vat} {status}</small>
                </p>
              ) : (
                <p className={s.planPrice}>
                  <span className="num">{formatEur(locale, 0)}</span>
                  <small>{t.freePrice}</small>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- 7. FAQ ---------- */

function StoryFaq({ locale }: { locale: Locale }) {
  const t = getWelcomeStoryMessages(locale).faq;
  return (
    <section className={`frame ${w.section} ${w.faqSection}`} aria-labelledby="faq-title">
      <Head id="faq-title" title={t.title} />
      <div className={w.faq}>
        {t.items.map((item) => (
          <details key={item.q} className={w.faqItem}>
            <summary><span>{item.q}</span><span className={w.faqIcon} aria-hidden="true" /></summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ---------- 8. Close ---------- */

function StoryClose({ locale }: { locale: Locale }) {
  const t = getWelcomeStoryMessages(locale).close;
  const hero = getWelcomeMessages(locale).hero;
  const m = getMessages(locale);
  return (
    <section className={`frame ${w.close}`} aria-labelledby="join-title" id="join">
      <div className={w.closePanel}>
        <div className={w.closeCopy}>
          <h2 id="join-title" className={w.closeTitle} data-w="reveal">{t.title}</h2>
          <p className={w.closeLede}>{t.body}</p>
          {/* A div, not a p: AuthDialogLink renders a <dialog> next to its link, and a dialog inside a p breaks hydration. */}
          <div className={s.closeSignIn}>
            {t.signInLead}{" "}
            <AuthDialogLink locale={locale} next={`/${locale}`} mode="sign-in" className={s.closeLink}>{t.signIn}</AuthDialogLink>
          </div>
          <Disclaimer text={m.common.disclaimer} compact />
        </div>
        <div className={`kit-card ${w.closeForm}`}>
          <SignedInSwap
            signedOut={<AuthForm locale={locale} next={`/${locale}`} headingLevel={2} hideHeading />}
            signedIn={<IntentLink className={`button cta ${w.ctaBig}`} href={`/${locale}/dashboard`}>{hero.signedIn}<G g="arrow" /></IntentLink>}
          />
        </div>
      </div>
    </section>
  );
}

/** Everything below the hero. Static copy and sample data only: no flag, store or request read, so the HTML is the same for every build and visitor. */
export function Story({ locale }: { locale: Locale }) {
  return (
    <>
      <ScoreStory locale={locale} />
      <SecFacts locale={locale} />
      <OnRecord locale={locale} />
      <Plans locale={locale} />
      <StoryFaq locale={locale} />
      <StoryClose locale={locale} />
      <StickyCta locale={locale} label={getWelcomeMessages(locale).sticky} />
      <DeferredWelcomeMotion />
    </>
  );
}
