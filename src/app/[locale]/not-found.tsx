"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { IconArrowRight, IconSearch } from "@/components/icons";
import { SEARCH_OPEN_EVENT } from "@/components/search/search-trigger";
import { getSearchMessages } from "@/i18n/search-messages";
import { defaultLocale, getStatusMessages, isLocale } from "@/i18n/status-messages";

export default function NotFound() {
  const params = useParams<{ locale?: string }>();
  const locale = params.locale && isLocale(params.locale) ? params.locale : defaultLocale;
  const m = getStatusMessages(locale);
  const links = [
    { href: `/${locale}`, text: m.errors.notFoundLinks.home },
    { href: `/${locale}/methodology`, text: m.errors.notFoundLinks.methodology },
    { href: `/${locale}/pricing`, text: m.errors.notFoundLinks.pricing },
  ];
  return (
    <div className="frame page state-page">
      <h1 className="title">{m.errors.notFoundTitle}</h1>
      <p className="lede">{process.env.DATA_MODE === "fixture" ? m.errors.notFoundBody : m.errors.notFoundBodyLive}</p>
      <p>{m.errors.notFoundSearch}</p>
      <div className="actions">
        <button type="button" className="button" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(SEARCH_OPEN_EVENT))}>
          <IconSearch />
          {getSearchMessages(locale).open}
        </button>
        <Link className="button secondary" href={`/${locale}/dashboard`}>
          {m.errors.notFoundAction}
          <IconArrowRight />
        </Link>
      </div>
      <nav className="actions" aria-label={m.errors.notFoundLinksLabel}>
        {links.map((link) => <Link key={link.href} href={link.href} prefetch={false}>{link.text}</Link>)}
      </nav>
    </div>
  );
}
