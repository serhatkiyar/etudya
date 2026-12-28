import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DashboardShell } from "@/components/DashboardShell";
import { useBillingMe, useSyncCheckout } from "@/hooks/useBilling";
import { ROUTES } from "@/lib/routes";
import { ProBadge } from "@/components/tutor/ProEntitlements";

const MAX_POLL_ATTEMPTS = 6;
const POLL_INTERVAL_MS = 2000;

export default function BillingSuccessPage() {
  const [params] = useSearchParams();
  const checkoutId = params.get("checkout_id")?.trim() ?? "";
  const syncCheckout = useSyncCheckout();
  const { data: billing, refetch } = useBillingMe();

  const [syncDone, setSyncDone] = useState(Boolean(billing?.is_pro));
  const [pollCount, setPollCount] = useState(0);
  const syncedRef = useRef(false);

  // 1. Immediate server-side checkout verification/sync when checkout_id is present
  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;

    if (!checkoutId || billing?.is_pro) {
      setSyncDone(true);
      return;
    }

    syncCheckout.mutate(checkoutId, {
      onSettled: () => setSyncDone(true),
    });
  }, [checkoutId, billing?.is_pro, syncCheckout]);

  // 2. Short fallback poll while Polar finalizes subscription or webhook delivers
  const isPro = Boolean(billing?.is_pro);
  useEffect(() => {
    if (!syncDone || isPro || pollCount >= MAX_POLL_ATTEMPTS) return;
    const timer = window.setTimeout(async () => {
      if (checkoutId) {
        try {
          await syncCheckout.mutateAsync(checkoutId);
        } catch {
          await refetch();
        }
      } else {
        await refetch();
      }
      setPollCount((c) => c + 1);
    }, POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [syncDone, isPro, pollCount, checkoutId, syncCheckout, refetch]);

  const stillWaiting = !isPro && (!syncDone || pollCount < MAX_POLL_ATTEMPTS);

  return (
    <DashboardShell title="Subscription Status" genislik="dar">
      <div className="mx-auto my-8 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
        {isPro ? (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
              ✓
            </div>
            <div className="mt-4 flex items-center justify-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900">
                Welcome to Etudya Pro
              </h1>
              <ProBadge />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Your subscription is active. Your personal educator page, external profile links (Website, WhatsApp & Social), and Pro badge are now unlocked.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to={ROUTES.tutorListing}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Add External Links to Profile
              </Link>
              <Link
                to={`${ROUTES.settings}?bolum=billing`}
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
              >
                View Billing Settings
              </Link>
            </div>
          </>
        ) : stillWaiting ? (
          <>
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900" />
            <h1 className="mt-5 text-xl font-bold text-slate-900">
              Confirming your Pro subscription…
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              We are verifying your checkout with Polar. This usually takes just a few seconds.
            </p>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl text-amber-700">
              ⏳
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              Payment received — activation in progress
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Your checkout has not finished syncing yet. Your Pro plan will unlock automatically as soon as Polar delivers confirmation.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPollCount(0);
                  refetch();
                }}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Check Status Again
              </button>
              <Link
                to={`${ROUTES.settings}?bolum=billing`}
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
              >
                Go to Billing Settings
              </Link>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
