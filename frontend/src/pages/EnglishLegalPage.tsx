import { useEffect } from "react";
import { Link } from "react-router-dom";
import { PublicShell } from "@/components/PublicShell";
import { Seo } from "@/components/Seo";
import { ROUTES } from "@/lib/routes";
import { OPERATOR } from "@/lib/legalContent";

export type EnglishLegalDocId = "terms" | "privacy" | "refund";

interface Section {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface DocDef {
  id: EnglishLegalDocId;
  path: string;
  title: string;
  description: string;
  updatedAt: string;
  sections: Section[];
}

const DOCS: Record<EnglishLegalDocId, DocDef> = {
  terms: {
    id: "terms",
    path: ROUTES.termsEn,
    title: "Terms of Service",
    description:
      "Terms of Service for Etudya Pro SaaS educator workspace and portfolio software subscriptions.",
    updatedAt: "December 28, 2026",
    sections: [
      {
        id: "scope",
        heading: "1. Nature of the Service (SaaS Software Subscription)",
        paragraphs: [
          "Etudya provides cloud-based workspace, digital portfolio, and web presence software for independent educators ('Etudya Pro').",
          "Your Etudya Pro subscription grants access strictly to software features — including a personal educator page (etudya.com/<slug>), external social/WhatsApp/website profile links, and a verified Pro badge. Subscription payments are solely for SaaS software access and do not constitute tutoring brokerage, commission, or educational service delivery by Etudya.",
        ],
      },
      {
        id: "billing",
        heading: "2. Billing, Merchant of Record & Renewals",
        paragraphs: [
          "All Etudya Pro subscriptions are billed in USD on a recurring monthly or annual basis. Our global order process, payment processing, tax/VAT collection, and invoicing are conducted by Polar.sh ('Polar'), acting as our Merchant of Record.",
          "Subscriptions automatically renew at the end of each billing cycle unless canceled beforehand via the Polar Customer Portal available in your Settings > Billing page.",
        ],
      },
      {
        id: "cancellation",
        heading: "3. Cancellation & Account Suspension",
        paragraphs: [
          "You may cancel your subscription at any time through the Customer Portal. Cancellation stops future renewals; your Pro entitlements remain active until the end of the current paid billing period, after which your account automatically reverts to the Free plan.",
          "Accounts suspended for policy violations cannot initiate new Pro subscriptions. External links must comply with applicable laws and must not contain malicious, deceptive, or infringing URLs.",
        ],
      },
      {
        id: "contact",
        heading: "4. Contact",
        paragraphs: [
          `For any questions regarding these Terms of Service or your SaaS subscription, please contact us at ${OPERATOR.email}.`,
        ],
      },
    ],
  },
  privacy: {
    id: "privacy",
    path: ROUTES.privacyEn,
    title: "Privacy Policy",
    description:
      "Privacy Policy describing how Etudya collects, uses, and protects personal data for educator workspace accounts.",
    updatedAt: "December 28, 2026",
    sections: [
      {
        id: "data-collected",
        heading: "1. Information We Collect",
        paragraphs: [
          "When you create an Etudya educator account or subscribe to Etudya Pro, we collect account identifiers (name, email address), profile information you choose to publish (bio, subjects, availability, external links), and subscription metadata (plan tier, billing interval, status, renewal timestamps).",
        ],
      },
      {
        id: "payment-data",
        heading: "2. Payment Data & Merchant of Record",
        paragraphs: [
          "Etudya does not store or process your credit card numbers or bank account credentials for Pro subscriptions. Payment details are collected and securely handled directly by Polar.sh (our Merchant of Record) and its PCI-DSS compliant payment processors.",
        ],
      },
      {
        id: "usage",
        heading: "3. How We Use Your Data",
        paragraphs: ["We use your information exclusively to:"],
        bullets: [
          "Provide and maintain your educator workspace and personal web page;",
          "Synchronize subscription status and Pro feature entitlements;",
          "Deliver transactional account notifications and customer support;",
          "Prevent abuse, fraud, and unauthorized access.",
        ],
      },
      {
        id: "rights",
        heading: "4. Data Retention & Your Rights",
        paragraphs: [
          "You can update your profile data or request account deletion directly from your Account Settings at any time. Billing records and invoices retained for tax compliance are managed in accordance with applicable statutory requirements.",
          `To exercise access, rectification, or deletion rights, contact ${OPERATOR.email}.`,
        ],
      },
    ],
  },
  refund: {
    id: "refund",
    path: ROUTES.refundEn,
    title: "Refund Policy",
    description:
      "Refund and cancellation policy for Etudya Pro SaaS subscriptions processed via Polar.sh.",
    updatedAt: "December 28, 2026",
    sections: [
      {
        id: "guarantee",
        heading: "1. 14-Day Refund Window",
        paragraphs: [
          "We want you to be confident trying Etudya Pro. If you are not satisfied with your initial Pro subscription purchase, you may request a full refund within 14 calendar days of the initial charge.",
        ],
      },
      {
        id: "renewals",
        heading: "2. Renewals & Cancellations",
        paragraphs: [
          "You can cancel auto-renewal at any time from Settings > Billing > Manage Subscription / Invoices. When you cancel, you will not be charged again and your Pro features will stay active until the end of your current billing period.",
          "If you were billed for an unintended renewal and contact us within 7 days of the renewal charge without active usage during the new cycle, we will review and issue a courteous refund where eligible.",
        ],
      },
      {
        id: "process",
        heading: "3. How Refunds Are Issued",
        paragraphs: [
          `To request a refund, email ${OPERATOR.email} with your account email and Polar receipt/order ID. Approved refunds are processed back to your original payment method through Polar.sh (our Merchant of Record) within 5–10 business days.`,
          "Once a refund is completed and the subscription is revoked, Pro features (external profile links and the Pro badge) automatically revert to the Free tier.",
        ],
      },
    ],
  },
};

const NAV_ORDER: EnglishLegalDocId[] = ["terms", "privacy", "refund"];

export default function EnglishLegalPage({ doc }: { doc: EnglishLegalDocId }) {
  const current = DOCS[doc];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [doc]);

  return (
    <PublicShell>
      <Seo
        title={`${current.title} — Etudya`}
        description={current.description}
        canonicalPath={current.path}
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
          <aside className="lg:w-56 lg:shrink-0">
            <p className="px-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
              Legal (English)
            </p>
            <nav className="mt-3 flex flex-row flex-wrap gap-1.5 lg:sticky lg:top-24 lg:flex-col">
              {NAV_ORDER.map((id) => {
                const item = DOCS[id];
                const active = id === doc;
                return (
                  <Link
                    key={id}
                    to={item.path}
                    className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.title}
                  </Link>
                );
              })}
              <Link
                to={ROUTES.pricing}
                className="mt-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                ← Back to Pricing
              </Link>
            </nav>
          </aside>

          <article className="min-w-0 flex-1">
            <header className="border-b border-slate-200 pb-6">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {current.title}
              </h1>
              <p className="mt-2 text-xs text-slate-500">
                Last updated: {current.updatedAt} · Etudya SaaS Educator Workspace
              </p>
            </header>

            <div className="mt-2 divide-y divide-slate-200">
              {current.sections.map((section) => (
                <section key={section.id} id={section.id} className="py-6">
                  <h2 className="text-base font-bold text-slate-900">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((text, idx) => (
                    <p
                      key={idx}
                      className="mt-3 text-sm leading-relaxed text-slate-600"
                    >
                      {text}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="mt-3 space-y-2">
                      {section.bullets.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex gap-3 text-sm leading-relaxed text-slate-600"
                        >
                          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <footer className="mt-4 rounded-2xl bg-slate-50 p-5 text-sm text-slate-600 ring-1 ring-slate-200">
              Questions? Reach out at{" "}
              <a
                href={`mailto:${OPERATOR.email}`}
                className="font-semibold text-slate-900 underline"
              >
                {OPERATOR.email}
              </a>
              .
            </footer>
          </article>
        </div>
      </div>
    </PublicShell>
  );
}
