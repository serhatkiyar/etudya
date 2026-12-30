import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Seo } from "@/components/Seo";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  useBillingMe,
  useBillingPlans,
  useCreateCheckout,
  useOpenBillingPortal,
} from "@/hooks/useBilling";
import { ROUTES } from "@/lib/routes";
import { girisAdresi } from "@/lib/girisAdresi";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import { useAuthStore } from "@/store/authStore";
import { ROLE_IDS, type BillingInterval } from "@/types";
import { ProBadge } from "@/components/tutor/ProEntitlements";

const FREE_FEATURES = [
  "Standard educator profile & teaching bio",
  "Subject catalog & weekly availability calendar",
  "Built-in student messaging & workspace tools",
  "Zero subscription fees — free forever",
];

const PRO_FEATURES = [
  "Personal educator page at etudya.com/<slug>",
  "External website, WhatsApp & social links on your profile",
  "Verified PRO educator badge",
  "Self-serve invoices, tax receipts & billing portal via Polar",
  "Cancel anytime — keep Pro access until period end",
];

function resolveSafeReturnPath(rawFrom: unknown, isTutor: boolean): string {
  if (
    typeof rawFrom === "string" &&
    rawFrom.startsWith("/") &&
    !rawFrom.startsWith("//") &&
    !rawFrom.startsWith(ROUTES.pricing) &&
    !rawFrom.startsWith("/billing") &&
    !rawFrom.startsWith("/giris") &&
    !rawFrom.startsWith("/kayit")
  ) {
    return rawFrom;
  }
  return isTutor ? ROUTES.bookings : ROUTES.home;
}

export default function PricingPage() {
  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const location = useLocation();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const { data: user } = useCurrentUser();
  const isTutor = user?.role_id === ROLE_IDS.TUTOR;

  const { data: plansData } = useBillingPlans();
  const { data: billing } = useBillingMe(Boolean(token && isTutor));
  const createCheckout = useCreateCheckout();
  const openPortal = useOpenBillingPortal();

  const monthlyPlan = plansData?.plans.find((p) => p.interval === "monthly");
  const yearlyPlan = plansData?.plans.find((p) => p.interval === "yearly");
  const monthlyPrice = monthlyPlan?.price_usd ?? 19;
  const yearlyPrice = yearlyPlan?.price_usd ?? 190;
  const activePrice = interval === "yearly" ? yearlyPrice : monthlyPrice;
  const billingAvailable = plansData?.billing_available ?? false;

  const navState = location.state as { from?: string } | null;
  const returnPath = resolveSafeReturnPath(navState?.from, isTutor);

  const handleClose = useCallback(() => {
    navigate(returnPath);
  }, [navigate, returnPath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose]);

  const handleUpgrade = () => {
    if (!token) {
      navigate(girisAdresi(new URLSearchParams(location.search), "login", "tutor"));
      return;
    }
    if (!isTutor) {
      toast.info("Etudya Pro subscriptions are available for Tutor accounts.");
      return;
    }
    if (billing?.is_pro && !billing.cancel_at_period_end) {
      openPortal.mutate(undefined, {
        onSuccess: (res) => window.location.assign(res.portal_url),
        onError: (err) =>
          toast.error(getErrorMessage(err, "Could not open the billing portal.")),
      });
      return;
    }

    createCheckout.mutate(interval, {
      onSuccess: (res) => {
        if (res.client_secret && res.polar_api_base_url) {
          navigate(
            `${ROUTES.billingCheckout}?interval=${encodeURIComponent(interval)}`,
            { state: { checkout: res, interval, from: returnPath } }
          );
          return;
        }
        window.location.assign(res.checkout_url);
      },
      onError: (err) => {
        toast.error(
          getErrorMessage(err, "Could not start checkout. Please try again.")
        );
      },
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Seo
        title="Upgrade your plan — Etudya Pro"
        description="Simple USD pricing for Etudya Pro — the SaaS portfolio and workspace subscription for independent educators."
        canonicalPath={ROUTES.pricing}
      />

      {/* Distraction-free top bar: logo left, close button right (ChatGPT-style) */}
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link
          to={returnPath}
          className="text-base font-bold tracking-tight text-slate-900 transition hover:opacity-75"
        >
          Etudya
        </Link>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close pricing"
          title="Close (Esc)"
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="h-5 w-5"
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18 18 6M6 6l12 12"
            />
          </svg>
        </button>
      </header>

      {/* Main centered pricing stage */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 pb-14 pt-2 sm:px-6">
        <div className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Upgrade your educator workspace
          </h1>

          {/* Billing interval pill toggle */}
          <div
            role="tablist"
            aria-label="Billing interval"
            className="mt-6 inline-flex items-center rounded-full bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={interval === "monthly"}
              onClick={() => setInterval("monthly")}
              className={`rounded-full px-5 py-1.5 text-sm font-medium transition ${
                interval === "monthly"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={interval === "yearly"}
              onClick={() => setInterval("yearly")}
              className={`flex items-center gap-1.5 rounded-full px-5 py-1.5 text-sm font-medium transition ${
                interval === "yearly"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Yearly</span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                Save 17%
              </span>
            </button>
          </div>
        </div>

        {/* Side-by-side plan cards (Pro first on mobile, right side on desktop) */}
        <div className="mt-9 grid gap-5 md:grid-cols-2">
          {/* Free card */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-7">
            <div className="flex items-center justify-between">
              <span className="text-lg font-semibold text-slate-900">Free</span>
            </div>

            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-slate-900">
                $0
              </span>
              <span className="text-sm text-slate-500">USD / month</span>
            </div>

            <p className="mt-3 text-sm text-slate-500">
              Create your educator profile and manage your teaching schedule.
            </p>

            <div className="mt-6">
              {token ? (
                <button
                  type="button"
                  disabled={!billing?.is_pro}
                  onClick={handleClose}
                  className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-500 transition enabled:hover:bg-slate-100 enabled:hover:text-slate-900 disabled:cursor-default"
                >
                  {billing?.is_pro ? "Included in Pro" : "Your current plan"}
                </button>
              ) : (
                <Link
                  to={ROUTES.register}
                  className="block w-full rounded-full border border-slate-300 bg-white px-4 py-2.5 text-center text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
                >
                  Get started free
                </Link>
              )}
            </div>

            <ul className="mt-7 flex-1 space-y-3 text-sm text-slate-700">
              {FREE_FEATURES.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <svg
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro card */}
          <div className="order-first flex flex-col rounded-2xl border-2 border-slate-900 bg-slate-50/50 p-7 shadow-sm md:order-none">
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-semibold text-slate-900">Pro</span>
              <ProBadge size="xs" />
            </div>

            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight text-slate-900">
                ${activePrice}
              </span>
              <span className="text-sm text-slate-500">
                USD / {interval === "yearly" ? "year" : "month"}
              </span>
            </div>

            <p className="mt-3 text-sm text-slate-600">
              {interval === "yearly"
                ? `Only $${(yearlyPrice / 12).toFixed(2)}/mo billed annually — unlock your personal page & links.`
                : "Your personal educator page, external social/WhatsApp links, and Pro badge."}
            </p>

            <div className="mt-6">
              <button
                type="button"
                onClick={handleUpgrade}
                disabled={
                  createCheckout.isPending ||
                  openPortal.isPending ||
                  (Boolean(token && isTutor) && !billingAvailable && !billing?.is_pro)
                }
                className="w-full rounded-full border border-transparent bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {createCheckout.isPending
                  ? "Preparing checkout…"
                  : billing?.is_pro && !billing.cancel_at_period_end
                    ? "Manage Pro subscription"
                    : "Upgrade to Pro"}
              </button>
              {!billingAvailable && (
                <p className="mt-2 text-center text-xs text-amber-700">
                  Checkout is currently unavailable in this environment.
                </p>
              )}
            </div>

            <ul className="mt-7 flex-1 space-y-3 text-sm text-slate-800">
              {PRO_FEATURES.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <svg
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-900"
                    aria-hidden
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>

      {/* Quiet compliance footer for Polar live approval */}
      <footer className="border-t border-slate-100 px-4 py-6 text-center text-xs text-slate-500">
        <p className="mx-auto max-w-2xl leading-relaxed">
          Etudya Pro is a SaaS educator workspace software subscription (not tutoring brokerage). Payments, VAT/sales tax, and invoices are handled by Polar.sh as Merchant of Record.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
          <Link to={ROUTES.termsEn} className="underline hover:text-slate-800">
            Terms of Service
          </Link>
          <Link to={ROUTES.privacyEn} className="underline hover:text-slate-800">
            Privacy Policy
          </Link>
          <Link to={ROUTES.refundEn} className="underline hover:text-slate-800">
            Refund Policy
          </Link>
          {isTutor && (
            <Link
              to={`${ROUTES.settings}?bolum=billing`}
              className="underline hover:text-slate-800"
            >
              Billing Settings
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
