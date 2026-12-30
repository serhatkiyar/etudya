import type { SeviyeMerdiveni } from "@/api/subjects";
import { Gender, TeachingMode, TutorSort } from "@/types";
import type { EgitmenAramasi } from "@/lib/aramaUrl";
import { uzaklikCipi } from "@/lib/aramaBasligi";
import { konumOzeti } from "@/lib/yerArama";

export const SIRALA_SECENEKLERI: ReadonlyArray<{
  deger: TutorSort | "";
  etiket: string;
  kisa: string;
}> = [
  { deger: "", etiket: "Önerilen", kisa: "Sırala" },
  { deger: TutorSort.PRICE_ASC, etiket: "En düşük ücret", kisa: "Ücret: Artan" },
  { deger: TutorSort.PRICE_DESC, etiket: "En yüksek ücret", kisa: "Ücret: Azalan" },
  { deger: TutorSort.RATING_DESC, etiket: "En yüksek puan", kisa: "Puan: Yüksek" },
];

export function siralaEtiketi(sirala: TutorSort | ""): string {
  return (
    SIRALA_SECENEKLERI.find((s) => s.deger === sirala)?.kisa ?? "Sırala"
  );
}

export function sonrakiSirala(sirala: TutorSort | ""): TutorSort | "" {
  const idx = SIRALA_SECENEKLERI.findIndex((s) => s.deger === sirala);
  return SIRALA_SECENEKLERI[(idx + 1) % SIRALA_SECENEKLERI.length].deger;
}

export function fiyatEtiketi(
  minFiyat: number | undefined,
  maxFiyat: number | undefined
): string {
  if (minFiyat !== undefined && maxFiyat !== undefined) {
    return `₺${minFiyat}–₺${maxFiyat}`;
  }
  if (minFiyat !== undefined) return `₺${minFiyat}+`;
  if (maxFiyat !== undefined) return `En çok ₺${maxFiyat}`;
  return "Fiyat";
}

export function seviyeEtiketi(
  seviyeId: number | undefined,
  merdivenler: readonly SeviyeMerdiveni[]
): string {
  if (seviyeId === undefined) return "Seviye";
  for (const m of merdivenler) {
    const bulunan = m.levels.find((s) => s.id === seviyeId);
    if (bulunan) return bulunan.name;
  }
  return "Seviye";
}

export function cinsiyetEtiketi(cinsiyet: Gender | ""): string {
  if (cinsiyet === Gender.FEMALE) return "Kadın";
  if (cinsiyet === Gender.MALE) return "Erkek";
  return "";
}

export function SiralaSecici({
  secili,
  onSec,
}: {
  secili: TutorSort | "";
  onSec: (deger: TutorSort | "") => void;
}) {
  return (
    <div role="radiogroup" aria-label="Sıralama ölçütü" className="space-y-1.5">
      {SIRALA_SECENEKLERI.map((opt) => {
        const aktif = secili === opt.deger;
        return (
          <button
            key={opt.deger || "default"}
            type="button"
            role="radio"
            aria-checked={aktif}
            onClick={() => onSec(opt.deger)}
            className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-left text-sm transition ${
              aktif
                ? "bg-slate-900 font-semibold text-white"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>{opt.etiket}</span>
            {aktif && (
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Sıfır sonuç kurtarma (NN/g Search: No Results Pages):
 * Yalnız "Tüm filtreleri temizle" değil, sonucu daraltan her aktif filtreyi
 * tek dokunuşla gevşetme çipi olarak gösterir.
 */
export function BosAramaKurtarma({
  degerler,
  merdivenler,
  ayarla,
  hasActiveFilters,
  onClearAll,
}: {
  degerler: EgitmenAramasi;
  merdivenler: readonly SeviyeMerdiveni[];
  ayarla: (yama: Partial<EgitmenAramasi>) => void;
  hasActiveFilters: boolean;
  onClearAll: () => void;
}) {
  const cips: Array<{ id: string; etiket: string; kaldir: () => void }> = [];

  if (degerler.q.trim()) {
    cips.push({
      id: "q",
      etiket: `"${degerler.q.trim()}"`,
      kaldir: () => ayarla({ q: "" }),
    });
  }
  for (const d of degerler.ders) {
    cips.push({
      id: `ders-${d}`,
      etiket: d,
      kaldir: () =>
        ayarla({
          ders: degerler.ders.filter((x) => x !== d),
          seviye: undefined,
        }),
    });
  }
  if (degerler.sekil.length > 0) {
    const ad =
      degerler.sekil[0] === TeachingMode.ONLINE ? "Uzaktan" : "Yüz yüze";
    cips.push({
      id: "sekil",
      etiket: ad,
      kaldir: () => ayarla({ sekil: [] }),
    });
  }
  if (degerler.konum.ilce.length > 0 || degerler.konum.yer) {
    const yerAd =
      konumOzeti({
        yer: degerler.konum.yer,
        ilce: degerler.konum.ilce,
        yakinimda: false,
        uzaktan: false,
      }) ?? degerler.konum.ilce.join(", ");
    cips.push({
      id: "konum",
      etiket: yerAd,
      kaldir: () => ayarla({ konum: { yer: null, ilce: [] } }),
    });
  }
  if (degerler.yakinimda) {
    cips.push({
      id: "yakinimda",
      etiket: uzaklikCipi(degerler.yaricap),
      kaldir: () => ayarla({ yakinimda: false, yaricap: undefined }),
    });
  }
  if (degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined) {
    cips.push({
      id: "fiyat",
      etiket: fiyatEtiketi(degerler.minFiyat, degerler.maxFiyat),
      kaldir: () => ayarla({ minFiyat: undefined, maxFiyat: undefined }),
    });
  }
  if (degerler.seviye !== undefined) {
    cips.push({
      id: "seviye",
      etiket: seviyeEtiketi(degerler.seviye, merdivenler),
      kaldir: () => ayarla({ seviye: undefined }),
    });
  }
  if (degerler.cinsiyet) {
    cips.push({
      id: "cinsiyet",
      etiket: cinsiyetEtiketi(degerler.cinsiyet),
      kaldir: () => ayarla({ cinsiyet: "" }),
    });
  }
  if (degerler.sinav) {
    cips.push({
      id: "sinav",
      etiket: degerler.sinav,
      kaldir: () => ayarla({ sinav: "" }),
    });
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center">
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="h-6 w-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z"
          />
        </svg>
      </div>
      <p className="mt-4 text-base font-semibold text-slate-900">
        Kriterlere uyan öğretmen bulunamadı
      </p>
      <p className="mt-1 max-w-md text-sm text-slate-500">
        {cips.length > 0
          ? "Aşağıdaki filtrelerden birini kaldırarak sonuçları genişletebilirsin."
          : "Farklı bir ders veya konum arayarak tekrar deneyebilirsin."}
      </p>

      {cips.length > 0 && (
        <div
          className="mt-4 flex max-w-lg flex-wrap items-center justify-center gap-2"
          aria-label="Aktif filtreleri kaldır"
        >
          {cips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={c.kaldir}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition hover:border-slate-900 hover:bg-slate-50"
            >
              <span>{c.etiket}</span>
              <span aria-hidden="true" className="text-slate-400">
                ✕
              </span>
              <span className="sr-only">filtresini kaldır</span>
            </button>
          ))}
        </div>
      )}

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onClearAll}
          className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Tüm filtreleri temizle
        </button>
      )}
    </div>
  );
}
