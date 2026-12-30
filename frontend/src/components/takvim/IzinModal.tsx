import { useState, type FormEvent } from "react";

import {
  ACIKLAMA,
  DUGME_SATIR_BIRINCIL,
  DUGME_SATIR_IKINCIL,
  DUGME_SATIR_TEHLIKE,
  ETIKET,
  KUCUK_ACIKLAMA,
} from "@/components/pano/stil";
import {
  CheckboxField,
  OutlinedInput,
  OutlinedTextarea,
} from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useCreateTimeOff, usePreviewTimeOff } from "@/hooks/useTimeOff";
import {
  formatIstanbulDateTime,
  formatIstanbulRange,
  istanbulInputToIso,
} from "@/lib/datetime";
import { getErrorDetail } from "@/lib/errors";
import { ADSIZ_UYE } from "@/lib/roles";
import { toast } from "@/store/toastStore";
import type { BookingOut, TimeOffPreview } from "@/types";

export interface IzinAraligi {
  baslangic: Date;
  bitis: Date;
  tumGun: boolean;
}

/** Aynı gün: "17 Eyl 2026 14:00 – 18:00"; günler farklıysa iki uç da tarihli (TSİ). */
export function izinAraligiMetni(startIso: string, endIso: string): string {
  const a = new Date(startIso);
  const b = new Date(endIso);
  return a.toDateString() === b.toDateString()
    ? `${formatIstanbulRange(startIso, endIso)} (TSİ)`
    : `${formatIstanbulDateTime(startIso)} – ${formatIstanbulDateTime(endIso)} (TSİ)`;
}

const iki = (n: number) => String(n).padStart(2, "0");

/** Yerel "yyyy-MM-dd". */
function gunDegeri(d: Date): string {
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

/** Yerel "yyyy-MM-ddTHH:mm" (`datetime-local`). */
function anDegeri(d: Date): string {
  return `${gunDegeri(d)}T${iki(d.getHours())}:${iki(d.getMinutes())}`;
}

/** "yyyy-MM-dd" → İstanbul gece yarısı (tarayıcı saat diliminden bağımsız). */
function gunBasi(deger: string): Date {
  return new Date(istanbulInputToIso(`${deger}T00:00`));
}

const ILK_GORUNEN = 3;
const NOT_EN_AZ = 3;

/**
 * İzin ekleme penceresi (Modül 7). Önce sunucuya önizleme sorulur; dört dal:
 *  • çakışan izin: aralıkta zaten izin var → kaydetme yok,
 *  • engelli: 12 saatten yakın onaylı ders var → kaydetme yok,
 *  • iptal edilecek dersler var → öğrenciye zorunlu not + tehlike düğmesi,
 *  • çakışma yok → doğrudan kaydedilir.
 * Karar ve iade sunucudadır; burası yalnız sonucu gösterir.
 */
export function IzinModal({ aralik, onClose }: { aralik: IzinAraligi; onClose: () => void }) {
  const [tumGun, setTumGun] = useState(aralik.tumGun);
  const [baslangic, setBaslangic] = useState(() =>
    aralik.tumGun ? gunDegeri(aralik.baslangic) : anDegeri(aralik.baslangic)
  );
  const [bitis, setBitis] = useState(() => {
    if (!aralik.tumGun) return anDegeri(aralik.bitis);
    // Tüm gün aralığının bitişi ertesi gece yarısıdır; alanda son gün görünür.
    const son = new Date(aralik.bitis.getTime() - 1);
    return gunDegeri(son);
  });
  const [baslik, setBaslik] = useState("");
  const [not, setNot] = useState("");
  const [onizleme, setOnizleme] = useState<TimeOffPreview | null>(null);
  const [hepsiAcik, setHepsiAcik] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [baslangicHatasi, setBaslangicHatasi] = useState<string | null>(null);
  const [bitisHatasi, setBitisHatasi] = useState<string | null>(null);
  const [notHatasi, setNotHatasi] = useState<string | null>(null);

  const onizle = usePreviewTimeOff();
  const olustur = useCreateTimeOff();
  const mesgul = onizle.isPending || olustur.isPending;

  const tumGunDegisti = (acik: boolean) => {
    setTumGun(acik);
    setBaslangic((v) => (acik ? v.slice(0, 10) : `${v.slice(0, 10)}T09:00`));
    setBitis((v) => (acik ? v.slice(0, 10) : `${v.slice(0, 10)}T18:00`));
    setHata(null);
    setBaslangicHatasi(null);
    setBitisHatasi(null);
  };

  /** Alanlardan ISO aralık; geçersizse null ve alan içi hata metni. */
  const isoAralik = (): { start_at: string; end_at: string } | null => {
    setBaslangicHatasi(null);
    setBitisHatasi(null);
    if (!baslangic || !bitis) {
      if (!baslangic) setBaslangicHatasi("Başlangıç seçin.");
      if (!bitis) setBitisHatasi(tumGun ? "Son günü seçin." : "Bitiş seçin.");
      return null;
    }
    let bas: Date;
    let son: Date;
    if (tumGun) {
      bas = gunBasi(baslangic);
      // Son günün ertesi İstanbul gece yarısı (sabit UTC+3, DST yok: +24 sa).
      son = new Date(gunBasi(bitis).getTime() + 24 * 60 * 60 * 1000);
    } else {
      bas = new Date(istanbulInputToIso(baslangic));
      son = new Date(istanbulInputToIso(bitis));
    }
    if (Number.isNaN(bas.getTime()) || Number.isNaN(son.getTime())) {
      if (Number.isNaN(bas.getTime())) setBaslangicHatasi("Geçerli bir tarih girin.");
      if (Number.isNaN(son.getTime())) setBitisHatasi("Geçerli bir tarih girin.");
      return null;
    }
    if (son <= bas) {
      setBitisHatasi("Bitiş başlangıçtan sonra olmalı.");
      return null;
    }
    return { start_at: bas.toISOString(), end_at: son.toISOString() };
  };

  const kaydet = (range: { start_at: string; end_at: string }, ogrenciNotu: string | null) => {
    setHata(null);
    olustur.mutate(
      { ...range, title: baslik.trim() || null, note: ogrenciNotu },
      {
        onSuccess: (sonuc) => {
          toast.success(
            sonuc.cancelled_count > 0
              ? `İzin eklendi; ${sonuc.cancelled_count} ders iptal edildi.`
              : "İzin eklendi."
          );
          if (sonuc.skipped_ids.length > 0) {
            toast.warning(
              `${sonuc.skipped_ids.length} dersin durumu bu sırada değişti ve iptal edilmedi; takviminden kontrol et.`
            );
          }
          onClose();
        },
        onError: (e) => {
          setHata(getErrorDetail(e, "İzin eklenemedi."));
          const durum = (e as { response?: { status?: number } })?.response?.status;
          if (durum !== 409) {
            setOnizleme(null);
            return;
          }
          // Yarış: engel ya da çakışma arada değişti. Güncel önizlemeyi yeniden
          // iste ve yaz; yazılan not korunur, kayıt otomatik tekrarlanmaz.
          onizle.mutate(range, {
            onSuccess: (sonuc) => {
              setHepsiAcik(false);
              setOnizleme(sonuc);
            },
            onError: () => setOnizleme(null),
          });
        },
      }
    );
  };

  const devam = (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    const range = isoAralik();
    if (!range) return;
    onizle.mutate(range, {
      onSuccess: (sonuc) => {
        if (!sonuc.blocked && !sonuc.overlap && sonuc.bookings.length === 0) {
          kaydet(range, null);
          return;
        }
        setHepsiAcik(false);
        setOnizleme(sonuc);
      },
      onError: (err) => setHata(getErrorDetail(err, "İzin kontrol edilemedi.")),
    });
  };

  const iptalliKaydet = (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    setNotHatasi(null);
    if (not.trim().length < NOT_EN_AZ) {
      setNotHatasi("İptal edilecek dersler için öğrencilere kısa bir not yazın (en az 3 karakter).");
      return;
    }
    const range = isoAralik();
    if (range) kaydet(range, not.trim());
  };

  const hataKutusu = hata && (
    <div
      role="alert"
      className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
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
  );

  // ── Dal 0: aralık mevcut bir izinle çakışıyor ──
  if (onizleme?.overlap) {
    return (
      <Modal open onClose={onClose} title="Bu aralığa izin eklenemez" maxWidth="max-w-lg">
        <p className={ACIKLAMA}>Bu aralıkta zaten iznin var.</p>
        {hataKutusu}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={() => setOnizleme(null)}>
            Tarihleri değiştir
          </button>
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={onClose}>
            Kapat
          </button>
        </div>
      </Modal>
    );
  }

  // ── Dal 1: engelli ──
  if (onizleme?.blocked) {
    const yakinlar = onizleme.bookings.filter((s) => !s.can_cancel).map((s) => s.booking);
    return (
      <Modal open onClose={onClose} title="Bu aralığa izin eklenemez" maxWidth="max-w-lg">
        <p className={ACIKLAMA}>
          Derse 12 saatten az kala iptal edemezsin. Bu aralıkta yakın derslerin var; izni bu
          derslerden sonra başlat ya da öğrencinle konuşup çözüm bul.
        </p>
        <DersListesi dersler={yakinlar} />
        {hataKutusu}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={() => setOnizleme(null)}>
            Tarihleri değiştir
          </button>
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={onClose}>
            Kapat
          </button>
        </div>
      </Modal>
    );
  }

  // ── Dal 2: iptal edilecek dersler var ──
  if (onizleme && onizleme.bookings.length > 0) {
    const tum = onizleme.bookings.map((s) => s.booking);
    const gorunen = hepsiAcik ? tum : tum.slice(0, ILK_GORUNEN);
    return (
      <Modal open onClose={onClose} title="Dersler iptal edilecek" maxWidth="max-w-lg">
        <form onSubmit={iptalliKaydet} noValidate>
          <p className={ACIKLAMA}>
            Bu izin {tum.length} dersi iptal eder; ödenmiş ücretler öğrencilere iade edilir. Onay
            bekleyen istekler reddedilir.
          </p>
          <DersListesi dersler={gorunen} />
          {tum.length > ILK_GORUNEN && (
            <button
              type="button"
              className="mt-2 text-base font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900"
              onClick={() => setHepsiAcik((v) => !v)}
              aria-expanded={hepsiAcik}
            >
              {hepsiAcik ? "Daha az göster" : `Daha fazla göster (${tum.length - ILK_GORUNEN})`}
            </button>
          )}
          <OutlinedTextarea
            wrapperClassName="mt-5"
            label="Öğrencilere not"
            rows={3}
            maxLength={500}
            value={not}
            onChange={(e) => {
              setNot(e.target.value);
              setNotHatasi(null);
            }}
            placeholder="Ör. Bu tarihlerde şehir dışındayım, yeni saat için mesaj atabilirsin."
            helper="Not, iptal bildirimiyle öğrencilere gider."
            error={notHatasi ?? undefined}
            required
          />
          {hataKutusu}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" className={DUGME_SATIR_IKINCIL} onClick={() => setOnizleme(null)}>
              Geri
            </button>
            <button type="submit" className={DUGME_SATIR_TEHLIKE} disabled={olustur.isPending}>
              {olustur.isPending ? "Kaydediliyor…" : "İzni ekle, dersleri iptal et"}
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  // ── Form ──
  const alanTuru = tumGun ? "date" : "datetime-local";
  return (
    <Modal open onClose={onClose} title="İzin ekle" maxWidth="max-w-lg">
      <form onSubmit={devam} className="space-y-4" noValidate>
        <CheckboxField
          label="Tüm gün"
          checked={tumGun}
          onChange={(e) => tumGunDegisti(e.target.checked)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <OutlinedInput
            key={`bas-${alanTuru}`}
            label="Başlangıç"
            type={alanTuru}
            step={tumGun ? undefined : 900}
            value={baslangic}
            error={baslangicHatasi ?? undefined}
            onChange={(e) => {
              setBaslangic(e.target.value);
              setBaslangicHatasi(null);
              setBitisHatasi(null);
              setHata(null);
            }}
            required
          />
          <OutlinedInput
            key={`son-${alanTuru}`}
            label={tumGun ? "Son gün" : "Bitiş"}
            type={alanTuru}
            step={tumGun ? undefined : 900}
            value={bitis}
            error={bitisHatasi ?? undefined}
            onChange={(e) => {
              setBitis(e.target.value);
              setBitisHatasi(null);
              setHata(null);
            }}
            required
          />
        </div>
        <OutlinedInput
          label="Başlık (isteğe bağlı)"
          type="text"
          maxLength={100}
          value={baslik}
          onChange={(e) => setBaslik(e.target.value)}
          placeholder="Ör. Tatil"
          helper="Saatler Türkiye saatiyle (TSİ), 15 dakikalık adımlarla seçilir; en fazla 60 gün."
        />
        {hataKutusu}
        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className={DUGME_SATIR_BIRINCIL} disabled={mesgul}>
            {mesgul ? "Kontrol ediliyor…" : "Devam"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DersListesi({ dersler }: { dersler: BookingOut[] }) {
  return (
    <ul className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200">
      {dersler.map((b) => (
        <li key={b.id} className="px-4 py-3">
          <p className={ETIKET}>{b.client_name || ADSIZ_UYE}</p>
          <p className={KUCUK_ACIKLAMA}>{formatIstanbulRange(b.start_at, b.end_at)} (TSİ)</p>
        </li>
      ))}
    </ul>
  );
}
