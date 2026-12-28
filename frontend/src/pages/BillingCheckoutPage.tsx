import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { Seo } from "@/components/Seo";
import { ProBadge } from "@/components/tutor/ProEntitlements";
import { useCreateCheckout, useSyncCheckout } from "@/hooks/useBilling";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { ROUTES } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import type { BillingInterval, CheckoutOut } from "@/types";

interface PolarAddressFields {
  country: "required" | "optional" | "disabled";
  state: "required" | "optional" | "disabled";
  city: "required" | "optional" | "disabled";
  postal_code: "required" | "optional" | "disabled";
  line1: "required" | "optional" | "disabled";
  line2: "required" | "optional" | "disabled";
}

interface PolarClientCheckout {
  id: string;
  status: string;
  client_secret: string;
  url: string;
  currency: string;
  amount: number;
  discount_amount: number;
  net_amount: number;
  tax_amount: number | null;
  total_amount: number;
  is_payment_form_required: boolean;
  is_payment_required: boolean;
  allow_discount_codes: boolean;
  customer_name: string | null;
  customer_email: string | null;
  customer_billing_address: {
    country?: string | null;
    state?: string | null;
    city?: string | null;
    postal_code?: string | null;
    line1?: string | null;
  } | null;
  billing_address_fields?: PolarAddressFields;
  payment_processor_metadata?: {
    publishable_key?: string;
    intent_status?: string;
    intent_client_secret?: string;
  };
  product?: {
    name?: string;
    recurring_interval?: string | null;
  } | null;
}

const COUNTRIES = [
  { code: "TR", label: "Turkey" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "DE", label: "Germany" },
  { code: "FR", label: "France" },
  { code: "NL", label: "Netherlands" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "ES", label: "Spain" },
  { code: "IT", label: "Italy" },
  { code: "PL", label: "Poland" },
  { code: "SE", label: "Sweden" },
  { code: "CH", label: "Switzerland" },
  { code: "AE", label: "United Arab Emirates" },
  { code: "IN", label: "India" },
  { code: "BR", label: "Brazil" },
  { code: "JP", label: "Japan" },
  { code: "SG", label: "Singapore" },
] as const;

const TOP_FEATURES = [
  "Cancel anytime via Billing Portal",
  "Personal educator page (etudya.com/<slug>)",
  "External website, WhatsApp & social links",
  "Verified PRO badge on your profile",
  "Automatic tax receipts & invoices",
];

function resolveSafeReturnPath(rawFrom: unknown): string {
  if (
    typeof rawFrom === "string" &&
    rawFrom.startsWith("/") &&
    !rawFrom.startsWith("//") &&
    !rawFrom.startsWith(ROUTES.pricing) &&
    !rawFrom.startsWith("/billing") &&
    !rawFrom.startsWith(ROUTES.login) &&
    !rawFrom.startsWith(ROUTES.register)
  ) {
    return rawFrom;
  }
  return ROUTES.bookings;
}

function formatCents(amount: number, currency = "usd"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amount / 100);
  } catch {
    return `$${(amount / 100).toFixed(2)}`;
  }
}

async function polarClientFetch<T>(
  baseUrl: string,
  clientSecret: string,
  pathSuffix: string,
  options?: RequestInit
): Promise<T> {
  const url = `${baseUrl.replace(/\/$/, "")}/checkouts/client/${encodeURIComponent(clientSecret)}${pathSuffix}`;
  const resp = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...(options?.headers ?? {}),
    },
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : Array.isArray(data?.detail) && data.detail[0]?.msg
          ? data.detail[0].msg
          : "Payment request failed. Please check your details and try again.";
    throw new Error(detail);
  }
  return data as T;
}

function CheckoutHeader({ returnPath }: { returnPath: string }) {
  const navigate = useNavigate();
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-8">
      <Link
        to={returnPath}
        className="text-base font-bold tracking-tight text-slate-900 transition hover:opacity-75"
      >
        Etudya
      </Link>
      <button
        type="button"
        onClick={() => navigate(returnPath)}
        aria-label="Close checkout"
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
  );
}

function CheckoutSkeleton({ returnPath }: { returnPath: string }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <CheckoutHeader returnPath={returnPath} />
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-2 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] lg:gap-12">
          <div className="space-y-6">
            <div className="h-9 w-64 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
          </div>
          <div className="h-[460px] animate-pulse rounded-3xl bg-slate-100" />
        </div>
      </main>
    </div>
  );
}

export default function BillingCheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: user } = useCurrentUser();
  const createCheckout = useCreateCheckout();

  const navState = location.state as {
    checkout?: CheckoutOut;
    interval?: BillingInterval;
    from?: string;
  } | null;

  const returnPath = resolveSafeReturnPath(navState?.from);

  const interval: BillingInterval =
    navState?.interval ??
    (params.get("interval") === "yearly" ? "yearly" : "monthly");

  const [session, setSession] = useState<CheckoutOut | null>(
    navState?.checkout ?? null
  );
  const [polarCheckout, setPolarCheckout] =
    useState<PolarClientCheckout | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 1. Ensure we have a backend-created Polar checkout session (supports direct reload)
  useEffect(() => {
    if (session) return;
    let cancelled = false;
    createCheckout.mutate(interval, {
      onSuccess: (res) => {
        if (!cancelled) setSession(res);
      },
      onError: (err) => {
        if (!cancelled) {
          setLoadError(
            getErrorMessage(err, "Could not start your checkout session.")
          );
        }
      },
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interval]);

  // 2. Load the public Polar client checkout (includes Stripe publishable_key & tax breakdown)
  useEffect(() => {
    if (!session?.client_secret || !session?.polar_api_base_url) return;
    let cancelled = false;
    polarClientFetch<PolarClientCheckout>(
      session.polar_api_base_url,
      session.client_secret,
      ""
    )
      .then((data) => {
        if (!cancelled) setPolarCheckout(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "Could not load checkout details."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session?.client_secret, session?.polar_api_base_url]);

  const publishableKey = polarCheckout?.payment_processor_metadata?.publishable_key;
  const stripePromise = useMemo<Promise<Stripe | null> | null>(
    () => (publishableKey ? loadStripe(publishableKey) : null),
    [publishableKey]
  );

  // Self-hosted Inter font faces for Stripe's cross-origin iframe in HTTPS prod
  // (HTTP localhost cannot be fetched from https://js.stripe.com due to mixed content,
  // so the explicit sans-serif fontFamily stack below guarantees crisp system sans in dev too).
  const stripeFonts = useMemo(() => {
    if (typeof window === "undefined" || window.location.protocol !== "https:") {
      return undefined;
    }
    const origin = window.location.origin;
    return [
      {
        family: "Inter",
        src: `url("${origin}/fonts/inter-latin.woff2") format("woff2")`,
        weight: "100 900",
        display: "swap",
        unicodeRange:
          "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2212, U+FEFF, U+FFFD",
      },
      {
        family: "Inter",
        src: `url("${origin}/fonts/inter-latin-ext.woff2") format("woff2")`,
        weight: "100 900",
        display: "swap",
        unicodeRange:
          "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0",
      },
    ];
  }, []);

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col bg-white text-slate-900">
        <CheckoutHeader returnPath={returnPath} />
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <h1 className="text-xl font-semibold text-slate-900">
            Could not load checkout
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-600">{loadError}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                navigate(ROUTES.pricing, {
                  replace: true,
                  state: { from: returnPath },
                })
              }
              className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Back to Pricing
            </button>
            {session?.checkout_url && (
              <a
                href={session.checkout_url}
                className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
              >
                Open Hosted Checkout
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!session || !polarCheckout || !stripePromise) {
    return <CheckoutSkeleton returnPath={returnPath} />;
  }

  const elementsMode =
    polarCheckout.total_amount > 0 ? ("subscription" as const) : ("setup" as const);

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <Seo
        title="Checkout — Etudya Pro"
        description="Complete your Etudya Pro SaaS educator workspace subscription."
        canonicalPath={ROUTES.billingCheckout}
        noindex
      />

      <CheckoutHeader returnPath={returnPath} />

      <Elements
        key={elementsMode}
        stripe={stripePromise}
        options={{
          mode: elementsMode,
          ...(elementsMode === "subscription"
            ? { amount: polarCheckout.total_amount }
            : {}),
          currency: polarCheckout.currency.toLowerCase(),
          paymentMethodCreation: "manual",
          ...(stripeFonts ? { fonts: stripeFonts } : {}),
          appearance: {
            theme: "stripe",
            variables: {
              colorPrimary: "#0f172a",
              colorBackground: "#ffffff",
              colorText: "#0f172a",
              colorTextSecondary: "#475569",
              colorTextPlaceholder: "#94a3b8",
              colorDanger: "#dc2626",
              fontFamily:
                'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
              fontSizeBase: "14px",
              fontWeightNormal: "400",
              fontWeightMedium: "500",
              fontWeightBold: "600",
              borderRadius: "12px",
              spacingUnit: "4px",
            },
            rules: {
              ".Label": {
                fontSize: "12px",
                fontWeight: "500",
                color: "#475569",
                marginBottom: "6px",
              },
              ".Tab": {
                border: "1px solid #e2e8f0",
                boxShadow: "none",
                padding: "10px 14px",
              },
              ".Tab--selected": {
                border: "1.5px solid #0f172a",
                boxShadow: "none",
              },
              ".TabLabel": {
                fontSize: "13px",
                fontWeight: "500",
              },
              ".Input": {
                border: "1px solid #e2e8f0",
                boxShadow: "none",
                fontSize: "14px",
                lineHeight: "20px",
                padding: "10px 14px",
              },
              ".Input:focus": {
                border: "1px solid #0f172a",
                boxShadow: "0 0 0 2px rgba(15, 23, 42, 0.08)",
              },
            },
          },
        }}
      >
        <CheckoutWorkspace
          baseUrl={session.polar_api_base_url!}
          clientSecret={session.client_secret!}
          hostedUrl={session.checkout_url}
          returnPath={returnPath}
          checkout={polarCheckout}
          onCheckoutUpdated={setPolarCheckout}
          defaultName={polarCheckout.customer_name || user?.full_name || ""}
          defaultEmail={polarCheckout.customer_email || user?.email || ""}
        />
      </Elements>
    </div>
  );
}

function CheckoutWorkspace({
  baseUrl,
  clientSecret,
  hostedUrl,
  returnPath,
  checkout,
  onCheckoutUpdated,
  defaultName,
  defaultEmail,
}: {
  baseUrl: string;
  clientSecret: string;
  hostedUrl: string;
  returnPath: string;
  checkout: PolarClientCheckout;
  onCheckoutUpdated: (c: PolarClientCheckout) => void;
  defaultName: string;
  defaultEmail: string;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const navigate = useNavigate();
  const syncCheckout = useSyncCheckout();

  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [country, setCountry] = useState(
    checkout.customer_billing_address?.country || "TR"
  );
  const [line1, setLine1] = useState(
    checkout.customer_billing_address?.line1 || ""
  );
  const [city, setCity] = useState(
    checkout.customer_billing_address?.city || ""
  );
  const [stateCode, setStateCode] = useState(
    checkout.customer_billing_address?.state || ""
  );
  const [postalCode, setPostalCode] = useState(
    checkout.customer_billing_address?.postal_code || ""
  );

  const [promoOpen, setPromoOpen] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [updatingTax, setUpdatingTax] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const initialTaxSyncedRef = useRef(false);

  const addrFields = checkout.billing_address_fields;
  const needsFullAddress =
    country === "US" ||
    addrFields?.line1 === "required" ||
    addrFields?.postal_code === "required";

  const syncStripeAmount = (updated: PolarClientCheckout) => {
    if (elements && updated.total_amount > 0) {
      elements.update({ amount: updated.total_amount });
    }
  };

  // Sync initial default country with Polar so VAT & total_amount are accurate before submit
  useEffect(() => {
    if (initialTaxSyncedRef.current) return;
    if (checkout.customer_billing_address?.country) {
      initialTaxSyncedRef.current = true;
      return;
    }
    initialTaxSyncedRef.current = true;
    let cancelled = false;
    setUpdatingTax(true);
    polarClientFetch<PolarClientCheckout>(baseUrl, clientSecret, "", {
      method: "PATCH",
      body: JSON.stringify({
        customer_billing_address: { country },
      }),
    })
      .then((updated) => {
        if (!cancelled) {
          onCheckoutUpdated(updated);
          syncStripeAmount(updated);
        }
      })
      .catch(() => {
        // Non-fatal; confirm step sends final billing address.
      })
      .finally(() => {
        if (!cancelled) setUpdatingTax(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCountryChange = async (nextCountry: string) => {
    setCountry(nextCountry);
    setUpdatingTax(true);
    try {
      const updated = await polarClientFetch<PolarClientCheckout>(
        baseUrl,
        clientSecret,
        "",
        {
          method: "PATCH",
          body: JSON.stringify({
            customer_billing_address: {
              country: nextCountry,
              ...(line1.trim() ? { line1: line1.trim() } : {}),
              ...(city.trim() ? { city: city.trim() } : {}),
              ...(stateCode.trim() ? { state: stateCode.trim() } : {}),
              ...(postalCode.trim() ? { postal_code: postalCode.trim() } : {}),
            },
          }),
        }
      );
      onCheckoutUpdated(updated);
      syncStripeAmount(updated);
    } catch {
      // Non-fatal; confirm step will send final billing address.
    } finally {
      setUpdatingTax(false);
    }
  };

  const handleApplyDiscount = async () => {
    const code = discountCode.trim();
    if (!code) return;
    setApplyingDiscount(true);
    setErrorMsg(null);
    try {
      const updated = await polarClientFetch<PolarClientCheckout>(
        baseUrl,
        clientSecret,
        "",
        {
          method: "PATCH",
          body: JSON.stringify({ discount_code: code }),
        }
      );
      onCheckoutUpdated(updated);
      syncStripeAmount(updated);
      toast.success("Promo code applied.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid promo code.");
    } finally {
      setApplyingDiscount(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim() || !email.trim()) {
      setErrorMsg("Please enter your full name and email address.");
      return;
    }

    setSubmitting(true);
    try {
      const billingAddress = {
        country,
        ...(line1.trim() ? { line1: line1.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(stateCode.trim() ? { state: stateCode.trim() } : {}),
        ...(postalCode.trim() ? { postal_code: postalCode.trim() } : {}),
      };

      let confirmationTokenId: string | undefined;
      let paymentMethodType: string | undefined;

      if (checkout.is_payment_form_required) {
        if (!stripe || !elements) {
          throw new Error("Payment form is still loading. Please wait a moment.");
        }
        const { error: submitError } = await elements.submit();
        if (submitError) {
          throw new Error(submitError.message || "Please check your card details.");
        }

        const { confirmationToken, error: tokenError } =
          await stripe.createConfirmationToken({
            elements,
            params: {
              payment_method_data: {
                billing_details: {
                  name: name.trim(),
                  email: email.trim(),
                  address: {
                    country,
                    line1: line1.trim() || undefined,
                    city: city.trim() || undefined,
                    state: stateCode.trim() || undefined,
                    postal_code: postalCode.trim() || undefined,
                  },
                },
              },
            },
          });

        if (tokenError || !confirmationToken) {
          throw new Error(
            tokenError?.message || "Could not verify payment method."
          );
        }
        confirmationTokenId = confirmationToken.id;
        paymentMethodType = confirmationToken.payment_method_preview?.type;
      }

      const confirmed = await polarClientFetch<PolarClientCheckout>(
        baseUrl,
        clientSecret,
        "/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            customer_name: name.trim(),
            customer_email: email.trim(),
            customer_billing_name: name.trim(),
            customer_billing_address: billingAddress,
            ...(confirmationTokenId
              ? { confirmation_token_id: confirmationTokenId }
              : {}),
            ...(paymentMethodType
              ? { payment_method_type: paymentMethodType }
              : {}),
          }),
        }
      );

      // 3D Secure / next action handling
      const intentStatus = confirmed.payment_processor_metadata?.intent_status;
      const intentSecret =
        confirmed.payment_processor_metadata?.intent_client_secret;
      if (intentStatus === "requires_action" && intentSecret && stripe) {
        const { error: nextActionError } = await stripe.handleNextAction({
          clientSecret: intentSecret,
        });
        if (nextActionError) {
          throw new Error(
            nextActionError.message || "Payment authentication was not completed."
          );
        }
      }

      // Sync with backend immediately so Pro unlocks right away
      try {
        await syncCheckout.mutateAsync(checkout.id);
      } catch {
        // BillingSuccessPage will also retry sync cleanly
      }
      navigate(
        `${ROUTES.billingSuccess}?checkout_id=${encodeURIComponent(checkout.id)}`,
        { replace: true }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Payment failed. Please try again."
      );
      setSubmitting(false);
    }
  };

  const intervalLabel =
    checkout.product?.recurring_interval === "year" ? "Yearly" : "Monthly";
  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";

  return (
    <main className="mx-auto max-w-5xl px-5 pb-16 pt-2 sm:px-8">
      <form
        onSubmit={handleSubmit}
        className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)] lg:items-start lg:gap-12"
      >
        {/* ── Left column: Payment & Billing details (wide) ── */}
        <div className="space-y-8">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                navigate(ROUTES.pricing, {
                  replace: true,
                  state: { from: returnPath },
                })
              }
              aria-label="Back to plans"
              title="Back to plans"
              className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                className="h-5 w-5"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 19.5 8.25 12l7.5-7.5"
                />
              </svg>
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Subscribe to Etudya Pro
            </h1>
          </div>

          {checkout.is_payment_form_required && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">Pay with</h2>
              <PaymentElement
                options={{
                  layout: "tabs",
                }}
              />
            </section>
          )}

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Billing details
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jane Doe"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                Country or region
              </label>
              <select
                value={country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className={inputCls}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {needsFullAddress && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    Street address
                  </label>
                  <input
                    type="text"
                    required={addrFields?.line1 === "required"}
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    placeholder="123 Main St"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    City
                  </label>
                  <input
                    type="text"
                    required={addrFields?.city === "required"}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    State / Province
                  </label>
                  <input
                    type="text"
                    required={addrFields?.state === "required"}
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    placeholder="CA"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600">
                    Postal code
                  </label>
                  <input
                    type="text"
                    required={addrFields?.postal_code === "required"}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* ── Right column: Plan & Order summary card (ChatGPT-style) ── */}
        <aside className="rounded-3xl border border-slate-200 bg-slate-50/80 p-6 sm:p-7 lg:sticky lg:top-8">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-slate-900">
              {checkout.product?.name || `Etudya Pro (${intervalLabel})`}
            </h2>
            <ProBadge size="xs" />
          </div>

          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Top features
          </p>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
            {TOP_FEATURES.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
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
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          {/* Promo code */}
          {checkout.allow_discount_codes && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              {!promoOpen ? (
                <button
                  type="button"
                  onClick={() => setPromoOpen(true)}
                  className="text-xs font-semibold text-slate-600 underline underline-offset-2 hover:text-slate-900"
                >
                  Add promo code
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={discountCode}
                    onChange={(e) => setDiscountCode(e.target.value)}
                    placeholder="Promo code"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleApplyDiscount}
                    disabled={applyingDiscount || !discountCode.trim()}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    {applyingDiscount ? "…" : "Apply"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Price breakdown */}
          <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>{intervalLabel} subscription</span>
              <span>{formatCents(checkout.amount, checkout.currency)}</span>
            </div>
            {checkout.discount_amount > 0 && (
              <div className="flex justify-between font-medium text-emerald-700">
                <span>Discount</span>
                <span>
                  -{formatCents(checkout.discount_amount, checkout.currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>VAT / Tax</span>
              <span>
                {updatingTax
                  ? "Calculating…"
                  : formatCents(checkout.tax_amount ?? 0, checkout.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold text-slate-900">
              <span>Due today</span>
              <span>{formatCents(checkout.total_amount, checkout.currency)}</span>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              updatingTax ||
              (checkout.is_payment_form_required && !stripe)
            }
            className="mt-5 w-full rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? "Processing payment…"
              : `Subscribe · ${formatCents(checkout.total_amount, checkout.currency)}`}
          </button>

          {/* Polar Merchant of Record legal mandate */}
          <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
            By clicking Subscribe, you authorize{" "}
            <strong className="font-medium text-slate-700">
              Polar Software, Inc.
            </strong>
            , our online reseller and Merchant of Record, to charge your selected payment method on a recurring basis until you cancel, and agree to our{" "}
            <Link to={ROUTES.termsEn} className="underline hover:text-slate-800">
              Terms
            </Link>{" "}
            and{" "}
            <Link to={ROUTES.refundEn} className="underline hover:text-slate-800">
              Refund Policy
            </Link>
            .
          </p>

          <div className="mt-3 text-center">
            <a
              href={hostedUrl}
              className="text-[11px] text-slate-400 underline hover:text-slate-600"
            >
              Prefer hosted Polar checkout? Open here
            </a>
          </div>
        </aside>
      </form>
    </main>
  );
}
