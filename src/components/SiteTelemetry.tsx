"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { AnalyticsConsentBanner } from "@/components/AnalyticsConsentBanner";
import { recordAccountActivity, recordAccountActivityAfterAuthChange } from "@/lib/account-activity";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import { ANALYTICS_CONSENT_REQUIRED, ANALYTICS_CONSENT_VERSION, analyticsChoiceMaxAgeSeconds, isConsentPromptPath, readBrowserAnalyticsConsent } from "@/lib/analytics-consent";
import { rememberFirstTouch } from "@/lib/signup-source";
import { beginProductAnalyticsIdentityChange, disableProductAnalytics, initializeProductAnalytics, initializeConsentedAnalytics, keepProductAnalyticsIdentity, setProductAnalyticsIdentity, trackConsentedProductEvent, trackProductEvent } from "@/lib/product-analytics";

const OPEN_EVENT = "ppp:open-analytics-consent";
const DISMISS_KEY = "ppp_analytics_consent_dismissed_at";
const DISMISS_FOR = 2 * 24 * 60 * 60 * 1000; // closing the banner with × asks again after two days
const subscribeHydration = () => () => {};
type Choice = { accepted: boolean; version: number };
type User = { id: string; email?: string | null; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> };

function isMissingSession(error: { name?: string } | null) { return error?.name === "AuthSessionMissingError"; }

function validAccountChoice(value: unknown): value is { accepted: boolean; version: 2; updated_at: string } {
  if (!value || typeof value !== "object") return false;
  const choice = value as Record<string, unknown>;
  const time = typeof choice.updated_at === "string" ? Date.parse(choice.updated_at) : NaN;
  return choice.version === ANALYTICS_CONSENT_VERSION && typeof choice.accepted === "boolean" && Number.isFinite(time) && Date.now() - time >= 0 && Date.now() - time <= analyticsChoiceMaxAgeSeconds(choice.accepted) * 1000;
}

async function saveChoice(accepted: boolean): Promise<void> {
  const response = await fetch("/api/analytics-consent", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accepted }),
  });
  const payload = await response.json().catch(() => null) as Choice | null;
  if (!response.ok || payload?.accepted !== accepted || payload.version !== ANALYTICS_CONSENT_VERSION) throw new Error("Could not save consent");
}

export function SiteTelemetry() {
  const pathname = usePathname();
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const browserChoice = hydrated ? readBrowserAnalyticsConsent() : null;
  const [choice, setChoice] = useState<boolean | null>(null);
  const [bannerOpen, setBannerOpen] = useState<boolean | null>(null);
  // Opened from cookie settings: shown on any page until the visitor chooses or closes it.
  const [requested, setRequested] = useState(false);
  // With the banner switched off (ANALYTICS_CONSENT_REQUIRED = false) every visitor counts as having allowed analytics.
  const resolvedChoice = ANALYTICS_CONSENT_REQUIRED ? choice ?? browserChoice : true;
  const showBanner = ANALYTICS_CONSENT_REQUIRED && (requested || (isConsentPromptPath(pathname) && (bannerOpen ?? (hydrated && browserChoice === null && !recentlyDismissed()))));
  const [saving, setSaving] = useState(false);
  const [analyticsReady, setAnalyticsReady] = useState(false);
  const [error, setError] = useState(false);
  const savingRef = useRef(false);
  const generation = useRef(0);
  const accepted = useRef(false);
  const lastBaselinePath = useRef<string | null>(null);
  const lastConsentedPath = useRef<string | null>(null);

  // First page of the tab session, kept in this browser only until a sign-up form posts it (signup-source.ts).
  useEffect(() => { rememberFirstTouch(); }, []);

  const syncIdentity = useCallback(async (user: User | null, version: number) => {
    if (version !== generation.current) return;
    if (!user) {
      accepted.current = true;
      await setProductAnalyticsIdentity(null);
      if (version === generation.current && readBrowserAnalyticsConsent() === true) setAnalyticsReady(true);
      return;
    }
    const existing = user.user_metadata?.analytics_consent;
    if (existing !== undefined && existing !== null && !validAccountChoice(existing)) {
      disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false);
      const previous = typeof existing === "object" ? existing as Record<string, unknown> : {};
      const previousAccepted = previous.accepted === true;
      // A rejection is asked about again once it is older than its three-month lifetime.
      const savedAt = typeof previous.updated_at === "string" ? Date.parse(previous.updated_at) : NaN;
      const rejectionExpired = !previousAccepted && Number.isFinite(savedAt) && Date.now() - savedAt > analyticsChoiceMaxAgeSeconds(false) * 1000;
      if (rejectionExpired) { setChoice(null); setBannerOpen(readBrowserAnalyticsConsent() === null && !recentlyDismissed()); return; }
      setChoice(previousAccepted ? null : false); setBannerOpen(previousAccepted);
      return;
    }
    if (validAccountChoice(existing)) {
      if (!existing.accepted) {
        disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false); setChoice(false); setBannerOpen(false);
        if (readBrowserAnalyticsConsent() !== false) { try { await saveChoice(false); } catch { /* preference is still off locally */ } }
        return;
      }
      if (version !== generation.current) return;
      if (readBrowserAnalyticsConsent() !== true) {
        accepted.current = false; await setProductAnalyticsIdentity(null);
        setChoice(readBrowserAnalyticsConsent()); setBannerOpen(readBrowserAnalyticsConsent() === null && !recentlyDismissed());
        return;
      }
      accepted.current = true; setChoice(true); setBannerOpen(false);
      await initializeConsentedAnalytics();
      if (version !== generation.current) return;
      await setProductAnalyticsIdentity(user.id, user.app_metadata?.role === "operator", user.email);
      if (version === generation.current) setAnalyticsReady(true);
      return;
    }
    // Unknown account preference may adopt only a prior explicit browser opt-in.
    if (readBrowserAnalyticsConsent() === true) {
      try {
        await saveChoice(true);
        if (version !== generation.current) return;
        accepted.current = true; setChoice(true); setBannerOpen(false);
        await initializeConsentedAnalytics();
        if (version !== generation.current) return;
        await setProductAnalyticsIdentity(user.id, user.app_metadata?.role === "operator", user.email);
        if (version === generation.current) setAnalyticsReady(true);
      } catch { if (version !== generation.current) return; disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false); setChoice(null); setError(true); }
    } else {
      accepted.current = false;
      await setProductAnalyticsIdentity(null);
      setChoice(readBrowserAnalyticsConsent());
      if (readBrowserAnalyticsConsent() === null) setBannerOpen(!recentlyDismissed());
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe(): void } | undefined;
    const version = ++generation.current;
    if (!ANALYTICS_CONSENT_REQUIRED) {
      // No banner: the full analytics layer runs for everyone, linked to the account when signed in.
      // Full-layer events are held from here until the account is known (product-analytics.ts), so the
      // first page and any account switch are sent under the right identity. Baseline capture never waits.
      beginProductAnalyticsIdentityChange();
      // `undefined` means the lookup failed: keep the identity the analytics client already has rather than
      // treating a network blip as a sign-out.
      const applyIdentity = async (applyVersion: number, user: User | null | undefined) => {
        await initializeConsentedAnalytics();
        if (!mounted || applyVersion !== generation.current) return;
        if (user === undefined) await keepProductAnalyticsIdentity();
        else await setProductAnalyticsIdentity(user?.id ?? null, user?.app_metadata?.role === "operator", user?.email);
        if (mounted && applyVersion === generation.current) setAnalyticsReady(true);
      };
      // The auth client loads after the page is on screen (browser-lazy.ts).
      const clientReady = loadBrowserSupabase();
      void (async () => {
        let user: User | null | undefined;
        try {
          const supabase = await clientReady;
          if (!mounted || version !== generation.current) return;
          const { data, error: authError } = await supabase.auth.getUser();
          user = data.user ? data.user as User : !authError || isMissingSession(authError) ? null : undefined;
        } catch { user = undefined; }
        if (mounted && version === generation.current) await applyIdentity(version, user);
      })();
      void clientReady.then((supabase) => {
        if (!mounted) return;
        subscription = supabase.auth.onAuthStateChange((event, session) => {
          window.setTimeout(() => recordAccountActivityAfterAuthChange(lastBaselinePath.current), 0);
          const nextVersion = ++generation.current;
          beginProductAnalyticsIdentityChange();
          // The callback carries the new session, so nothing has to be looked up (a token refresh keeps the account).
          const user = event === "SIGNED_OUT" || !session?.user ? null : session.user as User;
          // Supabase callbacks stay synchronous; apply once its lock is released.
          window.setTimeout(() => { void applyIdentity(nextVersion, user); }, 0);
        }).data.subscription;
      }, () => undefined);
      return () => { mounted = false; generation.current++; subscription?.unsubscribe(); };
    }
    const initialCookie = readBrowserAnalyticsConsent();
    // The auth client loads after the page is on screen (browser-lazy.ts); nothing here is needed for the first paint.
    const clientReady = loadBrowserSupabase();
    const bootstrap = async () => {
      try {
        const supabase = await clientReady;
        if (!mounted || version !== generation.current) return;
        const { data, error: authError } = await supabase.auth.getUser();
        if (!mounted || version !== generation.current) return;
        if (!authError && data.user) await syncIdentity(data.user as User, version);
        else if (isMissingSession(authError) && initialCookie === true) {
          accepted.current = true;
          await initializeConsentedAnalytics();
          if (mounted && version === generation.current) {
            await setProductAnalyticsIdentity(null);
            if (version === generation.current) setAnalyticsReady(true);
          }
        } else { disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false); }
      } catch {
        if (mounted && version === generation.current) { disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false); }
      }
    };
    void bootstrap();
    void clientReady.then((supabase) => {
    if (!mounted) return;
    subscription = supabase.auth.onAuthStateChange(() => {
      // Signing in without changing page: count the open page for the new account (deferred, like below).
      window.setTimeout(() => recordAccountActivityAfterAuthChange(lastBaselinePath.current), 0);
      const nextVersion = ++generation.current;
      accepted.current = false;
      setAnalyticsReady(false);
      disableProductAnalytics();
      void setProductAnalyticsIdentity(null);
      // Supabase callbacks stay synchronous; defer canonical lookup until its lock is released.
      window.setTimeout(() => {
          void supabase.auth.getUser().then(({ data, error: authError }) => {
            if (!mounted || nextVersion !== generation.current) return;
            if (authError || !data.user) {
              if (isMissingSession(authError) && readBrowserAnalyticsConsent() === true) {
                accepted.current = true;
                void initializeConsentedAnalytics().then(() => {
                  if (mounted && nextVersion === generation.current) {
                    void setProductAnalyticsIdentity(null).then(() => { if (nextVersion === generation.current) setAnalyticsReady(true); });
                  }
                });
              } else { accepted.current = false; setChoice(readBrowserAnalyticsConsent()); disableProductAnalytics(); }
              return;
            }
            void syncIdentity(data.user as User, nextVersion);
          }).catch(() => {
            if (mounted && nextVersion === generation.current) { accepted.current = false; setAnalyticsReady(false); disableProductAnalytics(); }
          });
      }, 0);
    }).data.subscription;
    }).catch(() => { /* No auth client: analytics stays anonymous until the next page. */ });
    const open = () => { setError(false); setRequested(true); setBannerOpen(true); };
    window.addEventListener(OPEN_EVENT, open);
    // Invalidate every pending async path during cleanup to prevent stale identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { mounted = false; generation.current++; subscription?.unsubscribe(); window.removeEventListener(OPEN_EVENT, open); };
  }, [syncIdentity]);

  useEffect(() => { void initializeProductAnalytics(); }, []);

  useEffect(() => {
    if (!pathname || lastBaselinePath.current === pathname) return;
    lastBaselinePath.current = pathname;
    trackProductEvent("$pageview", { path: pathname });
    recordAccountActivity(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!analyticsReady || resolvedChoice !== true || !pathname || lastConsentedPath.current === pathname) return;
    lastConsentedPath.current = pathname;
    trackConsentedProductEvent("pageview", { path: pathname });
  }, [analyticsReady, resolvedChoice, pathname]);

  const choose = async (next: boolean) => {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError(false);
    if (!next) { accepted.current = false; setAnalyticsReady(false); setChoice(false); disableProductAnalytics(); void setProductAnalyticsIdentity(null); }
    const choiceGeneration = generation.current;
    try {
      await saveChoice(next);
      if (choiceGeneration !== generation.current) return;
      try { localStorage.removeItem(DISMISS_KEY); } catch { /* optional */ }
      if (next) {
        const { data, error: authError } = await (await loadBrowserSupabase()).auth.getUser();
        if (choiceGeneration !== generation.current) return;
        if (authError && !isMissingSession(authError)) {
          disableProductAnalytics(); accepted.current = false; setAnalyticsReady(false); setChoice(false); setBannerOpen(true); setError(true); return;
        }
        await initializeConsentedAnalytics();
        if (choiceGeneration !== generation.current) return;
        if (!authError && data.user) await setProductAnalyticsIdentity(data.user.id, data.user.app_metadata?.role === "operator", data.user.email);
        else await setProductAnalyticsIdentity(null);
        if (choiceGeneration !== generation.current) return;
        accepted.current = true; setAnalyticsReady(true); setChoice(true); setBannerOpen(false); setRequested(false);
      } else {
        await setProductAnalyticsIdentity(null);
        setChoice(false); setBannerOpen(false); setRequested(false); setError(false);
      }
    } catch {
      if (choiceGeneration !== generation.current) return;
      accepted.current = false;
      disableProductAnalytics();
      setAnalyticsReady(false); setChoice(false);
      setError(true); setBannerOpen(true);
    } finally { savingRef.current = false; if (choiceGeneration === generation.current) setSaving(false); }
  };
  const dismiss = () => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* optional */ } setBannerOpen(false); setRequested(false); };

  // Pageviews and Web Vitals come from PostHog (Web Vitals via its remote project setting), so no Vercel
  // Web Analytics or Speed Insights script: both duplicated PostHog and bill per event on Pro.
  return <>
    {showBanner && <AnalyticsConsentBanner initialAnalytics={resolvedChoice === true} onChoice={accepted => void choose(accepted)} onDismiss={dismiss} busy={saving} error={error} />}
  </>;
}

/** Closing the banner without choosing keeps it away for a week; consent stays off meanwhile. */
function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    const age = Date.now() - at;
    return Number.isFinite(at) && at > 0 && age >= 0 && age < DISMISS_FOR;
  } catch { return false; }
}

export function openAnalyticsConsent() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}
