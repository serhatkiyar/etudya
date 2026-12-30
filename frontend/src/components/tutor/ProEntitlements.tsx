import type { ExternalLinks } from "@/types";

export function ProBadge({ size = "sm" }: { size?: "xs" | "sm" }) {
  const cls =
    size === "xs"
      ? "inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white"
      : "inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-white";
  return (
    <span className={cls} title="Etudya Pro Eğitmen">
      <svg
        viewBox="0 0 20 20"
        fill="currentColor"
        className={size === "xs" ? "h-3 w-3 text-amber-400" : "h-3.5 w-3.5 text-amber-400"}
        aria-hidden
      >
        <path
          fillRule="evenodd"
          d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z"
          clipRule="evenodd"
        />
      </svg>
      PRO
    </span>
  );
}

const LINK_LABELS: { key: keyof ExternalLinks; label: string }[] = [
  { key: "website", label: "Web sitesi" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "x", label: "X" },
];

export function hasAnyExternalLink(links?: ExternalLinks | null): boolean {
  if (!links) return false;
  return LINK_LABELS.some(({ key }) => Boolean(links[key]?.trim()));
}

export function ExternalLinksBar({
  links,
  compact = false,
}: {
  links?: ExternalLinks | null;
  compact?: boolean;
}) {
  if (!links) return null;
  const active = LINK_LABELS.filter(({ key }) => Boolean(links[key]?.trim()));
  if (active.length === 0) return null;

  return (
    <div
      className={
        compact
          ? "mt-3 flex flex-wrap justify-center gap-1.5"
          : "mt-4 flex flex-wrap gap-2"
      }
      aria-label="Dış bağlantılar"
    >
      {active.map(({ key, label }) => {
        const href = links[key]!.trim();
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
          >
            <span>{label}</span>
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              className="h-3 w-3 text-slate-400"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.5 3.5h6v6M12.5 3.5l-8 8"
              />
            </svg>
          </a>
        );
      })}
    </div>
  );
}
