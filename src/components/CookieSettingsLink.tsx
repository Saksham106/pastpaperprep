"use client";

import { openAnalyticsConsent } from "@/components/SiteTelemetry";
import { ANALYTICS_CONSENT_REQUIRED } from "@/lib/analytics-consent";

export function CookieSettingsLink() {
  // No banner to reopen while analytics doesn't ask for consent.
  if (!ANALYTICS_CONSENT_REQUIRED) return null;
  return <button type="button" className="cookie-settings-link" onClick={openAnalyticsConsent}>Cookie settings</button>;
}
