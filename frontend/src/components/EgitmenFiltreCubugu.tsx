import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { SeviyeMerdiveni } from "@/api/subjects";
import { FiyatAraligi } from "@/components/FiyatAraligi";
import { MesafeSecici } from "@/components/MesafeSecici";
import { SeviyeSecici } from "@/components/SeviyeSecici";
import {
  SiralaSecici,
  cinsiyetEtiketi,
  fiyatEtiketi,
  seviyeEtiketi,
  siralaEtiketi,
} from "@/components/EgitmenAramaParcalari";
import { useSubjects } from "@/hooks/useSubjects";
import { uzaklikCipi } from "@/lib/aramaBasligi";
import type { EgitmenAramasi } from "@/lib/aramaUrl";
import { dersAra } from "@/lib/dersArama";
import { konumOzeti, yerAra, yerinIlceleri, type YerSecimi } from "@/lib/yerArama";
import { Gender, TeachingMode } from "@/types";

type AcikMenu =
  | "ders"
  | "sekil"
  | "konum"
  | "fiyat"
  | "seviye"
  | "cinsiyet"
  | "sirala"
  | "uzaklik"
  | null;

const Chevron = ({ acik }: { acik: boolean }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${acik ? "rotate-180 text-slate-700" : ""}`}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
  </svg>
);

const ikonSinifi = "h-[18px] w-[18px] shrink-0 text-slate-400";

const DersIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
  </svg>
);

const SekilIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5a17.92 17.92 0 0 1-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418" />
  </svg>
);

const KonumIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
  </svg>
);

const UcretIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z" />
  </svg>
);

const CinsiyetIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
  </svg>
);

const SiralaIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5 7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" />
  </svg>
);

const FiltreIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
    <path d="M4 7h16M4 17h16" />
    <circle cx="9" cy="7" r="2.2" fill="white" />
    <circle cx="15" cy="17" r="2.2" fill="white" />
  </svg>
);

const AramaIkon = () => (
  <svg className={ikonSinifi} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
  </svg>
);

/** Portal açılır pencere — her hücrenin kendi genişliğine hizalı. */
function AcilirKutu({
  tetikleyici,
  acik,
  onKapat,
  genislik = "w-[280px]",
  ariaLabel,
  children,
}: {
  tetikleyici: ReactNode;
  acik: boolean;
  onKapat: () => void;
  genislik?: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const kok = useRef<HTMLDivElement>(null);
  const pencere = useRef<HTMLDivElement>(null);
  const [yer, setYer] = useState<{ sol: number; ust: number; minGenislik: number } | null>(null);

  useLayoutEffect(() => {
    if (!acik) {
      setYer(null);
      return;
    }
    const olc = () => {
      const r = kok.current?.getBoundingClientRect();
      if (!r) return;
      const tahmini =
        pencere.current?.offsetWidth ||
        (genislik.includes("380") ? 380 : genislik.includes("320") ? 320 : 280);
      const kenarPay = 16;
      const maksSol = Math.max(kenarPay, window.innerWidth - Math.max(tahmini, r.width) - kenarPay);
      setYer({
        sol: Math.max(kenarPay, Math.min(r.left, maksSol)),
        ust: r.bottom + 8,
        minGenislik: r.width,
      });
    };
    olc();
    window.addEventListener("resize", olc);
    window.addEventListener("scroll", olc, true);
    return () => {
      window.removeEventListener("resize", olc);
      window.removeEventListener("scroll", olc, true);
    };
  }, [acik, genislik]);

  useEffect(() => {
    if (!acik) return;
    const disari = (e: MouseEvent) => {
      const h = e.target as Node;
      if (kok.current?.contains(h) || pencere.current?.contains(h)) return;
      onKapat();
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") onKapat();
    };
    document.addEventListener("mousedown", disari);
    document.addEventListener("keydown", tus);
    return () => {
      document.removeEventListener("mousedown", disari);
      document.removeEventListener("keydown", tus);
    };
  }, [acik, onKapat]);

  return (
    <div ref={kok} className="relative min-w-0">
      {tetikleyici}
      {acik &&
        yer &&
        createPortal(
          <div
            ref={pencere}
            role="dialog"
            aria-label={ariaLabel}
            style={{ left: yer.sol, top: yer.ust, minWidth: yer.minGenislik }}
            className={`fixed z-50 ${genislik} overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.14)]`}
          >
            {children}
          </div>,
          document.body
        )}
    </div>
  );
}

/** 4×2 tek kart içindeki standart filtre hücresi (ikon + üst etiket + değer). */
function FiltreHucresi({
  ikon,
  etiket,
  deger,
  aktif,
  acik = false,
  pasif = false,
  rozet,
  okGoster = true,
  onClick,
}: {
  ikon: ReactNode;
  etiket: string;
  deger: string;
  aktif: boolean;
  acik?: boolean;
  pasif?: boolean;
  rozet?: number;
  okGoster?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={pasif}
      aria-expanded={okGoster ? acik : undefined}
      onClick={onClick}
      className={`flex h-full w-full items-center gap-3 px-4 py-3 text-left transition ${
        pasif
          ? "cursor-not-allowed bg-slate-50/70 opacity-55"
          : acik
            ? "bg-sky-50/60"
            : "hover:bg-slate-50/90"
      }`}
    >
      {ikon}
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
          {etiket}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <span
            className={`block truncate text-sm ${
              aktif ? "font-semibold text-slate-950" : "font-medium text-slate-700"
            }`}
          >
            {deger}
          </span>
          {rozet !== undefined && rozet > 0 && (
            <span
              aria-hidden="true"
              className="grid h-4 min-w-4 place-items-center rounded-full bg-slate-950 px-1 text-[10px] font-semibold leading-none text-white"
            >
              {rozet}
            </span>
          )}
        </span>
      </span>
      {okGoster && <Chevron acik={acik} />}
    </button>
  );
}

/**
 * Masaüstü tek kart içinde simetrik 4×2 öğretmen filtre çubuğu.
 *
 * - 1. Satır: Ders · Ders şekli · Konum · Saatlik ücret
 * - 2. Satır: Cinsiyet · Sırala · Tüm filtreler · İsim veya konu ara
 * - Tüm 8 hücre aynı ikon + üst etiket + değer görsel dilini paylaşır.
 * - Seçimler anında URL'ye (`ayarla`) yazılır.
 */
export function EgitmenFiltreCubugu({
  degerler,
  ayarla,
  seviyeMerdivenleri,
  filtreSayisi,
  hasActiveFilters,
  onClearAll,
  onOpenModal,
}: {
  degerler: EgitmenAramasi;
  ayarla: (yama: Partial<EgitmenAramasi>) => void;
  seviyeMerdivenleri: SeviyeMerdiveni[];
  filtreSayisi: number;
  hasActiveFilters: boolean;
  onClearAll: () => void;
  onOpenModal: () => void;
}) {
  const [acik, setAcik] = useState<AcikMenu>(null);
  const [dersSorgu, setDersSorgu] = useState("");
  const [yerSorgu, setYerSorgu] = useState("");
  const [aramaTaslak, setAramaTaslak] = useState(degerler.q);

  useEffect(() => {
    setAramaTaslak(degerler.q);
  }, [degerler.q]);

  const kapat = useCallback(() => setAcik(null), []);
  const toggle = (m: Exclude<AcikMenu, null>) =>
    setAcik((prev) => (prev === m ? null : m));

  const { data: katalog } = useSubjects("secim");
  const dersOnerileri = dersAra(katalog, dersSorgu, dersSorgu.trim() ? 8 : 6)
    .flatMap((g) => g.dersler)
    .slice(0, dersSorgu.trim() ? 8 : 6);

  const yerOnerileri = yerAra(yerSorgu).slice(0, 8);

  const seciliDers = degerler.ders[0] ?? "";
  const seciliSekil = degerler.sekil[0] ?? "";
  const onlineSecili = seciliSekil === TeachingMode.ONLINE;
  const konumMetni = onlineSecili
    ? "Online ders"
    : konumOzeti({
        yer: degerler.konum.yer,
        ilce: degerler.konum.ilce,
        yakinimda: degerler.yakinimda,
        uzaktan: false,
      }) ?? "Seçiniz";

  const sekilMetni =
    seciliSekil === TeachingMode.ONLINE
      ? "Online"
      : seciliSekil === TeachingMode.IN_PERSON
        ? "Yüz yüze"
        : "Seçiniz";

  const fiyatAktif =
    degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined;
  const fiyatMetni = fiyatAktif
    ? fiyatEtiketi(degerler.minFiyat, degerler.maxFiyat)
    : "Seçiniz";

  const cinsiyetMetni = degerler.cinsiyet
    ? cinsiyetEtiketi(degerler.cinsiyet)
    : "Seçiniz";

  const siralaMetni = degerler.sirala
    ? siralaEtiketi(degerler.sirala)
    : "Önerilen";

  const yerSec = (y: YerSecimi | null) => {
    ayarla({
      konum: {
        yer: y?.tur === "mahalle" ? y : null,
        ilce: yerinIlceleri(y),
      },
      yakinimda: false,
      yaricap: undefined,
    });
    setYerSorgu("");
    kapat();
  };

  const aramaGonder = (e: React.FormEvent) => {
    e.preventDefault();
    ayarla({ q: aramaTaslak.trim() });
  };

  return (
    <section aria-label="Öğretmen filtreleri" className="hidden space-y-2.5 md:block">
      {/* Tek birleşik simetrik 4×2 filtre kartı */}
      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.06)]">
        {/* ── 1. SATIR: Ders · Ders şekli · Konum · Saatlik ücret ── */}
        <div className="grid grid-cols-4 divide-x divide-slate-200/80">
          {/* 1. Ders */}
          <AcilirKutu
            ariaLabel="Ders seçimi"
            acik={acik === "ders"}
            onKapat={kapat}
            genislik="w-[280px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<DersIkon />}
                etiket="Ders seçin"
                deger={seciliDers || "Seçiniz"}
                aktif={Boolean(seciliDers)}
                acik={acik === "ders"}
                onClick={() => {
                  setDersSorgu("");
                  toggle("ders");
                }}
              />
            }
          >
            <div className="border-b border-slate-100 p-2.5">
              <input
                type="text"
                value={dersSorgu}
                onChange={(e) => setDersSorgu(e.target.value)}
                placeholder="Ders ara..."
                autoFocus
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
              />
            </div>
            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto py-1">
              {!dersSorgu.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    ayarla({ ders: [], seviye: undefined });
                    kapat();
                  }}
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-slate-50 ${
                    !seciliDers ? "font-semibold text-slate-950" : "font-medium text-slate-700"
                  }`}
                >
                  <span>Tüm dersler</span>
                </button>
              )}
              {dersOnerileri.map((s) => {
                const secili = seciliDers === s.name;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      ayarla({ ders: [s.name], seviye: undefined });
                      kapat();
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-slate-50 ${
                      secili ? "font-semibold text-slate-950" : "font-medium text-slate-700"
                    }`}
                  >
                    <span className="truncate">{s.name}</span>
                    {secili && (
                      <svg className="h-4 w-4 shrink-0 text-marka-metin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 5 5L20 7" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </AcilirKutu>

          {/* 2. Ders şekli */}
          <AcilirKutu
            ariaLabel="Ders şekli seçimi"
            acik={acik === "sekil"}
            onKapat={kapat}
            genislik="w-[240px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<SekilIkon />}
                etiket="Ders şekli"
                deger={sekilMetni}
                aktif={Boolean(seciliSekil)}
                acik={acik === "sekil"}
                onClick={() => toggle("sekil")}
              />
            }
          >
            <div className="divide-y divide-slate-100 py-1">
              {(
                [
                  { deger: "", etiket: "Fark etmez" },
                  { deger: TeachingMode.ONLINE, etiket: "Online" },
                  { deger: TeachingMode.IN_PERSON, etiket: "Yüz yüze" },
                ] as const
              ).map((opt) => {
                const secili = seciliSekil === opt.deger;
                return (
                  <button
                    key={opt.deger || "all"}
                    type="button"
                    onClick={() => {
                      ayarla({
                        sekil: opt.deger ? [opt.deger] : [],
                        ...(opt.deger === TeachingMode.ONLINE
                          ? { konum: { yer: null, ilce: [] }, yakinimda: false, yaricap: undefined }
                          : {}),
                      });
                      kapat();
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-slate-50 ${
                      secili ? "font-semibold text-slate-950" : "font-medium text-slate-700"
                    }`}
                  >
                    <span>{opt.etiket}</span>
                    {secili && (
                      <svg className="h-4 w-4 shrink-0 text-marka-metin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 5 5L20 7" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </AcilirKutu>

          {/* 3. Konum */}
          <AcilirKutu
            ariaLabel="Konum seçimi"
            acik={acik === "konum"}
            onKapat={kapat}
            genislik="w-[280px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<KonumIkon />}
                etiket="Konum"
                deger={konumMetni}
                aktif={!onlineSecili && (degerler.konum.ilce.length > 0 || Boolean(degerler.konum.yer))}
                acik={acik === "konum"}
                pasif={onlineSecili}
                onClick={() => {
                  setYerSorgu("");
                  toggle("konum");
                }}
              />
            }
          >
            <div className="border-b border-slate-100 p-2.5">
              <input
                type="text"
                value={yerSorgu}
                onChange={(e) => setYerSorgu(e.target.value)}
                placeholder="İl veya ilçe ara..."
                autoFocus
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
              />
            </div>
            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto py-1">
              {!yerSorgu.trim() && (
                <button
                  type="button"
                  onClick={() => yerSec(null)}
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-slate-50 ${
                    degerler.konum.ilce.length === 0 && !degerler.konum.yer
                      ? "font-semibold text-slate-950"
                      : "font-medium text-slate-700"
                  }`}
                >
                  <span>Tüm Türkiye</span>
                </button>
              )}
              {yerOnerileri.map((y) => (
                <button
                  key={`${y.secim.tur}:${y.altBaslik}:${y.baslik}`}
                  type="button"
                  onClick={() => yerSec(y.secim)}
                  className="flex w-full flex-col px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                >
                  <span className="truncate text-sm font-medium text-slate-800">{y.baslik}</span>
                  {y.altBaslik !== "Türkiye" && (
                    <span className="truncate text-xs text-slate-400">{y.altBaslik}</span>
                  )}
                </button>
              ))}
            </div>
          </AcilirKutu>

          {/* 4. Saatlik ücret */}
          <AcilirKutu
            ariaLabel="Saatlik ücret aralığı"
            acik={acik === "fiyat"}
            onKapat={kapat}
            genislik="w-[380px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<UcretIkon />}
                etiket="Saatlik ücret"
                deger={fiyatMetni}
                aktif={fiyatAktif}
                acik={acik === "fiyat"}
                onClick={() => toggle("fiyat")}
              />
            }
          >
            <div className="p-5">
              <FiyatAraligi acik={acik === "fiyat"} />
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
              <button
                type="button"
                disabled={!fiyatAktif}
                onClick={() => ayarla({ minFiyat: undefined, maxFiyat: undefined })}
                className="text-sm font-semibold text-slate-700 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                Temizle
              </button>
              <button
                type="button"
                onClick={kapat}
                className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Tamam
              </button>
            </div>
          </AcilirKutu>
        </div>

        {/* ── 2. SATIR: Cinsiyet · Sırala · Tüm filtreler · İsim veya konu ── */}
        <div className="grid grid-cols-4 divide-x divide-slate-200/80">
          {/* 5. Cinsiyet */}
          <AcilirKutu
            ariaLabel="Öğretmen cinsiyeti"
            acik={acik === "cinsiyet"}
            onKapat={kapat}
            genislik="w-[220px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<CinsiyetIkon />}
                etiket="Cinsiyet"
                deger={cinsiyetMetni}
                aktif={Boolean(degerler.cinsiyet)}
                acik={acik === "cinsiyet"}
                onClick={() => toggle("cinsiyet")}
              />
            }
          >
            <div className="divide-y divide-slate-100 py-1">
              {(
                [
                  { deger: "" as const, etiket: "Fark etmez" },
                  { deger: Gender.FEMALE, etiket: "Kadın" },
                  { deger: Gender.MALE, etiket: "Erkek" },
                ] as const
              ).map((opt) => {
                const secili = degerler.cinsiyet === opt.deger;
                return (
                  <button
                    key={opt.deger || "all"}
                    type="button"
                    onClick={() => {
                      ayarla({ cinsiyet: opt.deger });
                      kapat();
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition hover:bg-slate-50 ${
                      secili ? "font-semibold text-slate-950" : "font-medium text-slate-700"
                    }`}
                  >
                    <span>{opt.etiket}</span>
                    {secili && (
                      <svg className="h-4 w-4 shrink-0 text-marka-metin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 5 5L20 7" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </AcilirKutu>

          {/* 6. Sırala */}
          <AcilirKutu
            ariaLabel="Sıralama ölçütü"
            acik={acik === "sirala"}
            onKapat={kapat}
            genislik="w-[260px]"
            tetikleyici={
              <FiltreHucresi
                ikon={<SiralaIkon />}
                etiket="Sıralama"
                deger={siralaMetni}
                aktif={Boolean(degerler.sirala)}
                acik={acik === "sirala"}
                onClick={() => toggle("sirala")}
              />
            }
          >
            <div className="p-3">
              <SiralaSecici
                secili={degerler.sirala}
                onSec={(v) => {
                  ayarla({ sirala: v });
                  kapat();
                }}
              />
            </div>
          </AcilirKutu>

          {/* 7. Diğer filtreler (yaş aralığı, seviye & faset sayıları modalı) */}
          <div className="min-w-0">
            <FiltreHucresi
              ikon={<FiltreIkon />}
              etiket="Filtreler"
              deger={filtreSayisi > 0 ? `${filtreSayisi} filtre aktif` : "Seviye & yaş"}
              aktif={filtreSayisi > 0}
              rozet={filtreSayisi}
              okGoster={false}
              onClick={onOpenModal}
            />
          </div>

          {/* 8. İsim veya konu ara (aynı hücre diliyle gömülü girdi) */}
          <form
            onSubmit={aramaGonder}
            className="flex min-w-0 items-center gap-3 px-4 py-3 transition focus-within:bg-sky-50/60"
          >
            <AramaIkon />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="egitmen-kelime-ara"
                className="block text-[11px] font-medium uppercase tracking-wide text-slate-400"
              >
                Anahtar kelime
              </label>
              <div className="mt-0.5 flex items-center gap-1">
                <input
                  id="egitmen-kelime-ara"
                  type="text"
                  value={aramaTaslak}
                  onChange={(e) => setAramaTaslak(e.target.value)}
                  onBlur={() => {
                    if (aramaTaslak.trim() !== degerler.q) {
                      ayarla({ q: aramaTaslak.trim() });
                    }
                  }}
                  placeholder="İsim veya konu ara"
                  className="w-full min-w-0 bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
                />
                {aramaTaslak && (
                  <button
                    type="button"
                    aria-label="Aramayı temizle"
                    onClick={() => {
                      setAramaTaslak("");
                      ayarla({ q: "" });
                    }}
                    className="shrink-0 text-xs text-slate-400 hover:text-slate-700"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* İkincil bağlamsal şerit: seviye, mesafe, sınav veya tek tık temizle */}
      {(seviyeMerdivenleri.length > 0 || degerler.yakinimda || degerler.sinav || hasActiveFilters) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {seviyeMerdivenleri.length > 0 && (
            <AcilirKutu
              ariaLabel="Seviye seçimi"
              acik={acik === "seviye"}
              onKapat={kapat}
              genislik="w-[320px]"
              tetikleyici={
                <button
                  type="button"
                  aria-expanded={acik === "seviye"}
                  onClick={() => toggle("seviye")}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border bg-white px-3 text-xs font-semibold transition ${
                    degerler.seviye !== undefined
                      ? "border-slate-950 text-slate-950"
                      : "border-slate-300 text-slate-700 hover:border-slate-500"
                  }`}
                >
                  <span>{seviyeEtiketi(degerler.seviye, seviyeMerdivenleri)}</span>
                  <Chevron acik={acik === "seviye"} />
                </button>
              }
            >
              <div className="p-5">
                <SeviyeSecici
                  merdivenler={seviyeMerdivenleri}
                  secili={degerler.seviye}
                  sec={(id) => {
                    ayarla({ seviye: id });
                    kapat();
                  }}
                />
              </div>
            </AcilirKutu>
          )}

          {degerler.yakinimda && (
            <AcilirKutu
              ariaLabel="Mesafe filtresi"
              acik={acik === "uzaklik"}
              onKapat={kapat}
              genislik="w-[380px]"
              tetikleyici={
                <button
                  type="button"
                  aria-expanded={acik === "uzaklik"}
                  onClick={() => toggle("uzaklik")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-950 bg-white px-3 text-xs font-semibold text-slate-950"
                >
                  <span>{uzaklikCipi(degerler.yaricap)}</span>
                  <Chevron acik={acik === "uzaklik"} />
                </button>
              }
            >
              <div className="p-5">
                <MesafeSecici
                  yaricap={degerler.yaricap}
                  sec={(km) => ayarla({ yakinimda: true, yaricap: km })}
                  kaldir={() => {
                    ayarla({ yakinimda: false, yaricap: undefined });
                    kapat();
                  }}
                />
              </div>
            </AcilirKutu>
          )}

          {degerler.sinav && (
            <button
              type="button"
              onClick={() => ayarla({ sinav: "" })}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
            >
              <span>{degerler.sinav}</span>
              <span aria-hidden="true">✕</span>
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 py-1 text-xs font-semibold text-slate-500 underline-offset-2 transition hover:text-slate-950 hover:underline"
            >
              Filtreleri temizle
            </button>
          )}
        </div>
      )}
    </section>
  );
}
