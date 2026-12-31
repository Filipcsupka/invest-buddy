"use client";
import { getStatusMessages } from "@/i18n/status-messages";
import { useLocale } from "./locale-context";

export default function Loading() {
  const locale = useLocale();
  return (
    <div className="frame page loading" aria-busy="true">
      <p className="loading-label" role="status">
        {getStatusMessages(locale).loading}
      </p>
      <span className="skeleton skeleton-title" />
      <span className="skeleton skeleton-line" />
      <span className="skeleton skeleton-line is-short" />
      <span className="skeleton skeleton-rows" aria-hidden="true" />
    </div>
  );
}
