import { useEffect, useId, useMemo, useState, type FormEvent } from "react";

import {
  ACIKLAMA,
  DUGME_SATIR_BIRINCIL,
  DUGME_SATIR_IKINCIL,
  ETIKET,
  KUCUK_ACIKLAMA,
} from "@/components/pano/stil";
import {
  OutlinedInput,
  OutlinedSelect,
  OutlinedTextarea,
} from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import {
  useMyStudents,
  useOfferLesson,
  useSeriOlustur,
  useSeriOnizleme,
} from "@/hooks/useDersTeklifi";
import { formatIstanbulTime, formatRange } from "@/lib/datetime";
import { getErrorDetail } from "@/lib/errors";
import { formatTRY } from "@/lib/money";
import { ADSIZ_UYE, ROL_ETIKETI } from "@/lib/roles";
import { toast } from "@/store/toastStore";
import {
  ROLE_IDS,
  type LessonSeriesCreate,
  type LessonSeriesPreview,
  type SeriesConflictReason,
  type SeriesDuration,
} from "@/types";

export interface TeklifAraligi {
  baslangic: Date;
  bitis: Date;
}

type DersTipi = "tek" | "haftalik";

const SURELER: SeriesDuration[] = [30, 60, 90, 120];
const HAFTALAR = Array.from({ length: 11 }, (_, i) => i + 2); // 2–12
const VARSAYILAN_HAFTA = 4;

const NEDEN_METNI: Record<SeriesConflictReason, string> = {
  TOO_SOON: "24 saatten yakın",
  TIME_OFF: "iznin var",
  OUTSIDE_AVAILABILITY: "müsaitliğin dışında",
  TUTOR_BUSY: "o saatte dersin var",
  STUDENT_BUSY: "öğrencinin başka dersi var",
};

// Seri günü sunucuda Türkiye saatiyle hesaplanır; özet de aynı saati gösterir.
const istanbulGunAdi = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  weekday: "long",
});

/**
 * Ders teklifi penceresi (Modül 8).
 *
 * Preply'da eğitmen takvimden doğrudan ders planlar; orada öğrencinin ön
 * ödemeli ders bakiyesi olduğu için ödeme adımı yoktur. Bizde ödeme ders
 * başınadır, bu yüzden aynı yer TEKLİF üretir: ders `PENDING` doğar, öğrenci
 * kabul edip ödeyince kesinleşir. Kurallar (24 saat, müsaitlik, izin, çakışma)
 * ve ücret sınırı sunucudadır; burası yalnız formdur.
 *
 * "Haftalık" tipinde aynı gün ve saatte 2–12 haftalık seri kurulur. Önce
 * sunucuya simülasyon sorulur (hangi haftalar şimdi, hangileri pencere
 * açıldıkça teklif edilir, hangileri çakışır); her ders yine ayrı tekliftir.
 */
export function DersTeklifModal({
  aralik,
  onClose,
  varsayilanOgrenciId,
}: {
  aralik: TeklifAraligi;
  onClose: () => void;
  /** Öğrenciler sayfasındaki "Ders teklif et"ten gelinince ön seçili öğrenci. */
  varsayilanOgrenciId?: number;
}) {
  const kimlik = useId();
  const [ogrenciId, setOgrenciId] = useState<number | "">(varsayilanOgrenciId ?? "");
  const [ucret, setUcret] = useState("");
  const [not, setNot] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [ogrenciHatasi, setOgrenciHatasi] = useState<string | null>(null);
  const [ucretHatasi, setUcretHatasi] = useState<string | null>(null);
  const [tip, setTip] = useState<DersTipi>("tek");

  const dakika = useMemo(
    () => Math.round((aralik.bitis.getTime() - aralik.baslangic.getTime()) / 60000),
    [aralik]
  );
  const [sure, setSure] = useState<SeriesDuration>(() =>
    SURELER.includes(dakika as SeriesDuration) ? (dakika as SeriesDuration) : 60
  );
  const [hafta, setHafta] = useState(VARSAYILAN_HAFTA);
  const [onizleme, setOnizleme] = useState<LessonSeriesPreview | null>(null);

  const ogrenciler = useMyStudents(true);
  // Ön seçili id listede yoksa (ör. ilk 100 kaydın dışında) seçim boşa düşer;
  // kontrollü <select> görünmeyen bir değer tutmasın.
  useEffect(() => {
    if (
      ogrenciId !== "" &&
      ogrenciler.data &&
      !ogrenciler.data.some((o) => o.client_id === ogrenciId)
    ) {
      setOgrenciId("");
    }
  }, [ogrenciId, ogrenciler.data]);
  const teklif = useOfferLesson();
  const onizle = useSeriOnizleme();
  const seri = useSeriOlustur();
  const mesgul = teklif.isPending || onizle.isPending || seri.isPending;

  /** Alan değişince önceki simülasyon geçersizdir: yeniden "Kontrol et" istenir. */
  function degisti<T>(ayarla: (v: T) => void) {
    return (v: T) => {
      ayarla(v);
      setOnizleme(null);
      setHata(null);
      setOgrenciHatasi(null);
      setUcretHatasi(null);
    };
  }

  const seriIstegi = (): LessonSeriesCreate => ({
    client_id: Number(ogrenciId),
    first_start_at: aralik.baslangic.toISOString(),
    duration_min: sure,
    weeks: hafta,
    notes: not.trim() || null,
    price: ucret.trim() ? ucret.trim() : null,
  });

  const seriGonder = () => {
    if (!onizleme) {
      onizle.mutate(seriIstegi(), {
        onSuccess: setOnizleme,
        onError: (err) => setHata(getErrorDetail(err, "Seri kontrol edilemedi.")),
      });
      return;
    }
    seri.mutate(seriIstegi(), {
      onSuccess: (sonuc) => {
        toast.success(
          sonuc.offered.length > 0
            ? `Haftalık seri kuruldu; ${sonuc.offered.length} ders teklifi öğrenciye iletildi.`
            : "Haftalık seri kuruldu; dersler pencere açıldıkça teklif edilecek."
        );
        if (sonuc.skipped.length > 0) {
          toast.warning(`${sonuc.skipped.length} ders planlanamadı; o haftalar atlandı.`);
        }
        onClose();
      },
      onError: (err) => {
        setHata(getErrorDetail(err, "Seri oluşturulamadı."));
        // Kayıt anında durum değişmiş olabilir: önizleme yeniden istensin.
        setOnizleme(null);
      },
    });
  };

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    setOgrenciHatasi(null);
    setUcretHatasi(null);
    let gecersiz = false;
    if (ogrenciId === "") {
      setOgrenciHatasi("Lütfen bir öğrenci seçin.");
      gecersiz = true;
    }
    if (ucret.trim() !== "") {
      const sayisal = Number(ucret);
      if (!Number.isFinite(sayisal) || sayisal < 0) {
        setUcretHatasi("Geçerli bir ücret tutarı girin.");
        gecersiz = true;
      }
    }
    if (gecersiz) return;
    if (tip === "haftalik") {
      seriGonder();
      return;
    }
    teklif.mutate(
      {
        client_id: Number(ogrenciId),
        start_at: aralik.baslangic.toISOString(),
        end_at: aralik.bitis.toISOString(),
        notes: not.trim() || null,
        price: ucret.trim() ? ucret.trim() : null,
      },
      {
        onSuccess: () => {
          toast.success("Ders teklifin öğrenciye iletildi.");
          onClose();
        },
        onError: (err) => setHata(getErrorDetail(err, "Ders teklifi gönderilemedi.")),
      }
    );
  };

  const liste = ogrenciler.data ?? [];
  const baslangicIso = aralik.baslangic.toISOString();
  const seriBitisIso = new Date(aralik.baslangic.getTime() + sure * 60_000).toISOString();
  const aciklama =
    tip === "tek"
      ? `${formatRange(baslangicIso, aralik.bitis.toISOString())} · ${dakika} dk`
      : `İlk ders: ${formatRange(baslangicIso, seriBitisIso)} · ${sure} dk`;
  const gunAdi = istanbulGunAdi.format(aralik.baslangic);
  const gunAdiBuyuk = gunAdi.charAt(0).toLocaleUpperCase("tr-TR") + gunAdi.slice(1);
  const catismalar = onizleme?.occurrences.filter((o) => o.status === "CONFLICT") ?? [];

  let birincilMetin: string;
  if (tip === "tek") birincilMetin = teklif.isPending ? "Gönderiliyor…" : "Teklifi gönder";
  else if (onizle.isPending) birincilMetin = "Kontrol ediliyor…";
  else if (seri.isPending) birincilMetin = "Gönderiliyor…";
  else birincilMetin = onizleme ? "Seriyi gönder" : "Kontrol et";

  const tipDugmesi = (deger: DersTipi, etiket: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={tip === deger}
      className={`h-11 flex-1 rounded-xl border-2 px-4 text-sm font-semibold transition ${
        tip === deger
          ? "border-marka bg-marka-soft text-marka-metin"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
      onClick={() => degisti(setTip)(deger)}
    >
      {etiket}
    </button>
  );

  const ucretYardim = `Boş bırakırsan ilanındaki saatlik ücret uygulanır. İndirim yapabilirsin; ilan ücretinin üstüne çıkamazsın.${
    ucret.trim() && tip === "tek" && Number.isFinite(Number(ucret)) && Number(ucret) >= 0
      ? ` Öğrenci ${formatTRY(ucret)} ödeyecek.`
      : ""
  }`;

  return (
    <Modal open onClose={onClose} title="Ders planla" description={aciklama}>
      <form className="space-y-5" onSubmit={gonder} noValidate>
        <div>
          {ogrenciler.isLoading ? (
            <div className="h-[58px] animate-pulse rounded-xl bg-slate-100" />
          ) : ogrenciler.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
            >
              <p>Liste yüklenemedi.</p>
              <button
                type="button"
                onClick={() => void ogrenciler.refetch()}
                className="mt-2 font-semibold text-marka-metin underline underline-offset-2"
              >
                Tekrar dene
              </button>
            </div>
          ) : liste.length === 0 ? (
            <p className={ACIKLAMA}>
              Henüz ders ilişkin olan bir öğrenci yok. Teklif yalnız daha önce dersi olan
              öğrenciye gönderilebilir.
            </p>
          ) : (
            <OutlinedSelect
              id={`${kimlik}-ogrenci`}
              label={ROL_ETIKETI[ROLE_IDS.CLIENT]}
              required
              value={ogrenciId}
              error={ogrenciHatasi ?? undefined}
              onChange={(e) =>
                degisti(setOgrenciId)(e.target.value === "" ? "" : Number(e.target.value))
              }
            >
              <option value="">Seç</option>
              {liste.map((o) => (
                <option key={o.client_id} value={o.client_id}>
                  {o.full_name || ADSIZ_UYE} · {o.lesson_count} ders
                </option>
              ))}
            </OutlinedSelect>
          )}
        </div>

        <div className="space-y-2">
          <p className={ETIKET} id={`${kimlik}-tip`}>
            Ders tipi
          </p>
          <div role="radiogroup" aria-labelledby={`${kimlik}-tip`} className="flex gap-3">
            {tipDugmesi("tek", "Tek")}
            {tipDugmesi("haftalik", "Haftalık")}
          </div>
        </div>

        {tip === "haftalik" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <OutlinedSelect
                id={`${kimlik}-sure`}
                label="Süre"
                value={sure}
                onChange={(e) => degisti(setSure)(Number(e.target.value) as SeriesDuration)}
              >
                {SURELER.map((s) => (
                  <option key={s} value={s}>
                    {s} dk
                  </option>
                ))}
              </OutlinedSelect>
              <OutlinedSelect
                id={`${kimlik}-hafta`}
                label="Hafta sayısı"
                value={hafta}
                onChange={(e) => degisti(setHafta)(Number(e.target.value))}
              >
                {HAFTALAR.map((h) => (
                  <option key={h} value={h}>
                    {h} hafta
                  </option>
                ))}
              </OutlinedSelect>
            </div>
            <p className={ACIKLAMA}>
              Her {gunAdiBuyuk} {formatIstanbulTime(baslangicIso)} · {hafta} hafta
            </p>
          </div>
        )}

        <OutlinedInput
          id={`${kimlik}-ucret`}
          label={tip === "haftalik" ? "Ders başı ücret (isteğe bağlı)" : "Ücret (isteğe bağlı)"}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          placeholder="İlanındaki ücret"
          value={ucret}
          error={ucretHatasi ?? undefined}
          helper={ucretYardim}
          onChange={(e) => degisti(setUcret)(e.target.value)}
        />

        <OutlinedTextarea
          id={`${kimlik}-not`}
          label="Öğrenciye not (isteğe bağlı)"
          rows={3}
          maxLength={500}
          placeholder="Ders konusu veya hazırlık notu ekleyebilirsiniz..."
          value={not}
          onChange={(e) => degisti(setNot)(e.target.value)}
        />

        {tip === "tek" ? (
          <p className={KUCUK_ACIKLAMA}>
            Ders, öğrenci kabul edip ödeme yapınca kesinleşir. Ödeme ders onaylanana kadar
            bekletilir.
          </p>
        ) : (
          <p className={KUCUK_ACIKLAMA}>
            Her ders ayrı teklif olarak gider; öğrenci kabul edip ödeyince kesinleşir. Seriyi sen
            ya da öğrencin istediğiniz an bitirebilirsiniz.
          </p>
        )}

        {tip === "haftalik" && onizleme && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-4" aria-live="polite">
            <p className={ETIKET}>Şimdi teklif edilecek: {onizleme.offer_now_count}</p>
            <p className={ETIKET}>Pencere açıldıkça teklif edilecek: {onizleme.later_count}</p>
            {onizleme.offer_now_count === 0 && (
              <p className="text-base leading-6 text-red-700">
                İlk iki haftada planlanabilir ders yok; seriyi başka bir tarihle başlat.
              </p>
            )}
            {catismalar.length > 0 && (
              <div className="space-y-1 pt-1">
                <p className="text-base font-semibold leading-6 text-red-700">
                  {catismalar.length} ders planlanamıyor
                </p>
                <ul className="space-y-1">
                  {catismalar.map((o) => (
                    <li key={o.index} className={KUCUK_ACIKLAMA}>
                      {formatRange(o.start_at, o.end_at)}
                      {o.reason ? ` · ${NEDEN_METNI[o.reason]}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {onizleme.price.amount && (
              <p className={`pt-1 ${KUCUK_ACIKLAMA}`}>
                Öğrenci ders başına {formatTRY(onizleme.price.amount)} ödeyecek.
              </p>
            )}
          </div>
        )}

        {hata && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-500"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{hata}</span>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={onClose}>
            Vazgeç
          </button>
          <button
            type="submit"
            className={DUGME_SATIR_BIRINCIL}
            disabled={mesgul || liste.length === 0 || (tip === "haftalik" && onizleme?.offer_now_count === 0)}
          >
            {birincilMetin}
          </button>
        </div>
      </form>
    </Modal>
  );
}
