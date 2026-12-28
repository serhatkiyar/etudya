import { Link } from "react-router-dom";
import { useBillingMe, useOpenBillingPortal } from "@/hooks/useBilling";
import { useMyTutorProfile } from "@/hooks/useTutorProfile";
import { ROUTES, ilanYolu } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import { ProBadge } from "@/components/tutor/ProEntitlements";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: "Active", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  trialing: { label: "Trial", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  canceled: { label: "Cancels at period end", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  past_due: { label: "Past due", cls: "bg-red-50 text-red-700 ring-red-200" },
  revoked: { label: "Ended", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  incomplete: { label: "Incomplete", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
  none: { label: "Free plan", cls: "bg-slate-100 text-slate-700 ring-slate-200" },
};

function formatUsdDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BillingSection() {
  const { data: billing, isLoading, isError, refetch } = useBillingMe();
  const { data: tutor } = useMyTutorProfile();
  const openPortal = useOpenBillingPortal();

  const handleOpenPortal = () => {
    openPortal.mutate(undefined, {
      onSuccess: (res) => {
        window.location.assign(res.portal_url);
      },
      onError: (err) => {
        toast.error(
          getErrorMessage(err, "Could not open the billing portal. Please try again.")
        );
      },
    });
  };

  if (isLoading) {
    return (
      <section className="space-y-4">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
      </section>
    );
  }

  if (isError || !billing) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-bold text-slate-900">Billing & Subscription</h2>
        <p className="mt-2 text-sm text-slate-600">
          We could not load your subscription status right now.
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Retry
        </button>
      </section>
    );
  }

  const badge = STATUS_BADGE[billing.status] ?? STATUS_BADGE.none;
  const periodEndText = formatUsdDate(billing.current_period_end);
  const planTitle = billing.is_pro
    ? billing.billing_interval === "yearly"
      ? "Etudya Pro · Yearly"
      : "Etudya Pro · Monthly"
    : "Etudya Free";

  const hasCustomerHistory = billing.status !== "none";
  const personalPath = tutor ? ilanYolu(tutor) : null;

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Billing & Subscription</h2>
        <p className="mt-1 text-sm text-slate-500">
          Manage your Etudya Pro SaaS educator workspace plan, invoices, and payment method via Polar.
        </p>
      </div>

      {/* Active Plan Card */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-lg font-bold text-slate-900">{planTitle}</h3>
              {billing.is_pro && <ProBadge size="xs" />}
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badge.cls}`}
              >
                {badge.label}
              </span>
            </div>

            {periodEndText && (
              <p className="mt-2 text-sm text-slate-600">
                {billing.cancel_at_period_end
                  ? `Pro access continues until ${periodEndText}, then reverts to Free.`
                  : billing.is_pro
                    ? `Current billing period ends on ${periodEndText}.`
                    : `Previous subscription ended on ${periodEndText}.`}
              </p>
            )}

            {!billing.is_pro && !periodEndText && (
              <p className="mt-2 text-sm text-slate-600">
                Upgrade to Pro to unlock your personal tutor page, external social/WhatsApp/website links, and Pro badge.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasCustomerHistory && (
              <button
                type="button"
                onClick={handleOpenPortal}
                disabled={openPortal.isPending || !billing.billing_available}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {openPortal.isPending
                  ? "Opening portal…"
                  : "Manage Subscription / Invoices"}
              </button>
            )}

            {(!billing.is_pro || billing.cancel_at_period_end) && (
              <Link
                to={ROUTES.pricing}
                state={{ from: `${ROUTES.settings}?bolum=billing` }}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                {billing.is_pro ? "View Plans" : "Upgrade to Pro"}
              </Link>
            )}
          </div>
        </div>

        {!billing.billing_available && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Online subscription checkout and portal are currently disabled in this environment.
          </div>
        )}
      </div>

      {/* Entitlements Summary */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          Included Workspace Features
        </h3>
        <ul className="mt-4 divide-y divide-slate-100">
          <EntitlementRow
            enabled={billing.entitlements.has_personal_page}
            title="Personal Educator Page"
            description={
              personalPath && billing.entitlements.has_personal_page
                ? `Your shareable page is active at ${window.location.origin}${personalPath}`
                : "Dedicated shareable profile URL (etudya.com/<slug>) for your students."
            }
            action={
              personalPath && billing.entitlements.has_personal_page ? (
                <a
                  href={personalPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-600"
                >
                  Open page
                </a>
              ) : undefined
            }
          />
          <EntitlementRow
            enabled={billing.entitlements.can_show_external_links}
            title="External Links (Website, WhatsApp & Social)"
            description="Display direct links to your website, WhatsApp, Instagram, YouTube, LinkedIn, and X on your public profile."
            action={
              billing.entitlements.can_show_external_links ? (
                <Link
                  to={ROUTES.tutorListing}
                  className="text-xs font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-600"
                >
                  Edit links
                </Link>
              ) : undefined
            }
          />
          <EntitlementRow
            enabled={billing.entitlements.has_pro_badge}
            title="Pro Educator Badge"
            description="Verified PRO indicator displayed on your educator profile."
          />
        </ul>
      </div>

      <p className="text-xs text-slate-500">
        Payments, VAT/sales tax, and invoices are processed by Polar.sh as Merchant of Record.{" "}
        <Link to={ROUTES.termsEn} className="underline hover:text-slate-700">
          Terms
        </Link>{" "}
        ·{" "}
        <Link to={ROUTES.privacyEn} className="underline hover:text-slate-700">
          Privacy
        </Link>{" "}
        ·{" "}
        <Link to={ROUTES.refundEn} className="underline hover:text-slate-700">
          Refund Policy
        </Link>
      </p>
    </section>
  );
}

function EntitlementRow({
  enabled,
  title,
  description,
  action,
}: {
  enabled: boolean;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            enabled
              ? "bg-emerald-100 text-emerald-700"
              : "bg-slate-100 text-slate-400"
          }`}
          aria-hidden
        >
          {enabled ? "✓" : "–"}
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </li>
  );
}
