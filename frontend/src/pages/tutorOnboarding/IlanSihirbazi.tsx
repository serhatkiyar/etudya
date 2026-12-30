import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { Seo } from "@/components/Seo";
import { PlainButton } from "@/components/ui/PlainButton";
import { FullScreenSpinner } from "@/components/Spinner";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useMyEducations } from "@/hooks/useEducations";
import {
  useMyTutorProfile,
  useTutorListingAction,
  useUpdateTutorProfile,
} from "@/hooks/useTutorProfile";
import { getErrorMessage } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";
import { TutorStatus, type TutorOut } from "@/types";

import { AdimDersler } from "./adimlar/Dersler";
import { AdimFotograf } from "./adimlar/Fotograf";
import { AdimBaslik, AdimHakkinda, AdimYontem } from "./adimlar/Metinler";
import { AdimOzet } from "./adimlar/Ozet";
import { AdimTelefon } from "./adimlar/Telefon";
import { AdimUcret } from "./adimlar/Ucret";
import { AdimYer } from "./adimlar/Yer";
import type { AdimProps } from "./adimlar/ortak";
import {
  ADIMLAR,
  BOS_DURUM,
  SON_ADIM,
  adimiSinirla,
  type DisDurum,
  type Durum,
  type Hata,
} from "./sozlesme";
import {
  AdimGovde,
  AdimHaritasi,
  AdimHatasi,
  AksiyonCubugu,
  IlerlemeSeridi,
  BilgiKarti,
  IkiKolon,
} from "./kabuk";
import { Tebrikler } from "./Tebrikler";

/**
 * İlan oluşturma sihirbazı — tek soru, tek ekran.
 *
 * NEDEN VAR: eğitmenin ilanını yayına sokması için dört ayrı ekranı (ilan
 * ayarları, profil, hesap ayarları, ödeme) kendi başına bulması gerekiyordu;
 * üstelik yayın kapısının aradığı diploma, "Onaya Gönder" düğmesinin olduğu
 * ekranda DEĞİLDİ. Bu akış aynı alanları tek bir sırada topluyor ve kapıyı
 * koşulun doldurulduğu adıma taşıyor.
 *
 * `/ilan-ayarlari` yerini ALMAZ: orası mevcut ilanın editörü olarak kalır.
 * Sihirbaz yalnız ilk yayına çıkış yolu.
 */

const ADIM_BILESENI: Record<string, (p: AdimProps) => JSX.Element> = {
  dersler: AdimDersler,
  baslik: AdimBaslik,
  yontem: AdimYontem,
  hakkinda: AdimHakkinda,
  yer: AdimYer,
  ucret: AdimUcret,
  fotograf: AdimFotograf,
  telefon: AdimTelefon,
  ozet: AdimOzet,
};

/** Sunucudan gelen ilanı sihirbazın çalışma durumuna çevirir. */
function sunucudanDurum(t: TutorOut): Durum {
  // Sunucu `{ "12": [3, 4] }` biçiminde döner — JSON anahtarı daima dize.
  const seviyeler: Record<number, number[]> = {};
  for (const [sid, ids] of Object.entries(t.subject_levels ?? {})) {
    seviyeler[Number(sid)] = ids;
  }
  return {
    subjects: t.subjects ?? [],
    subjectLevels: seviyeler,
    headline: t.headline ?? "",
    lessonInfo: t.lesson_info ?? "",
    bio: t.bio ?? "",
    teachingMode: t.teaching_mode ?? "",
    district: t.district ?? "",
    locationText: t.location_text ?? "",
    locationLat: t.location_lat ?? null,
    locationLng: t.location_lng ?? null,
    hourlyRate: t.hourly_rate ?? "",
    firstLessonFree: !!t.first_lesson_free,
    introVideoUrl: t.intro_video_url ?? "",
    gender: t.gender ?? "",
  };
}

export default function IlanSihirbazi() {
  const [arama, setArama] = useSearchParams();
  const navigate = useNavigate();
  const profil = useMyTutorProfile();
  const kullanici = useCurrentUser();
  const egitimler = useMyEducations();
  const kaydet = useUpdateTutorProfile();
  const yayinla = useTutorListingAction("submit");

  const [durum, setDurum] = useState<Durum>(BOS_DURUM);
  const [kaydedilenYamalar, setKaydedilenYamalar] = useState<
    Record<string, string>
  >({});
  const [hata, setHata] = useState<Hata | null>(null);
  const [bitti, setBitti] = useState(false);
  // Adım haritasında yalnız ULAŞILMIŞ adımlar açılabilir: ileri atlamak,
  // aradaki adımların doğrulamasını sessizce atlatırdı.
  const [enUzak, setEnUzak] = useState(0);
  const govdeRef = useRef<HTMLDivElement>(null);
  const yuklendi = useRef(false);

  // Sunucudaki taslak BİR KEZ okunur. Her yenilemede yeniden yazılsaydı,
  // kullanıcının o adımda yazdığı ama henüz kaydedilmemiş metin silinirdi.
  useEffect(() => {
    if (yuklendi.current || !profil.data) return;
    yuklendi.current = true;
    const baslangic = sunucudanDurum(profil.data);
    setDurum(baslangic);
    const yamalar: Record<string, string> = {};
    for (const a of ADIMLAR) {
      if (a.yama) yamalar[a.anahtar] = JSON.stringify(a.yama(baslangic));
    }
    setKaydedilenYamalar(yamalar);
  }, [profil.data]);

  const adimNo = adimiSinirla(Number(arama.get("adim") ?? 0));
  const adim = ADIMLAR[adimNo];

  const kirli = useMemo(() => {
    if (bitti || !adim.yama) return false;
    const onceki = kaydedilenYamalar[adim.anahtar];
    if (onceki === undefined) return false;
    return JSON.stringify(adim.yama(durum)) !== onceki;
  }, [adim, bitti, durum, kaydedilenYamalar]);

  // Kaydedilmemiş değişiklik varken yanlışlıkla yenileme/kapatmayı uyar.
  useEffect(() => {
    if (!kirli) return;
    const uyar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", uyar);
    return () => window.removeEventListener("beforeunload", uyar);
  }, [kirli]);

  // Sayfa yenilendiğinde ya da doğrudan `?adim=` ile gelindiğinde de o adım
  // ulaşılmış sayılır; aksi hâlde harita kullanıcının bulunduğu adımı bile
  // kilitli gösterirdi.
  useEffect(() => {
    setEnUzak((p) => Math.max(p, adimNo));
  }, [adimNo]);

  const gitAdim = useCallback(
    (n: number) => {
      setHata(null);
      setEnUzak((p) => Math.max(p, adimiSinirla(n)));
      setArama(
        (p) => {
          const y = new URLSearchParams(p);
          y.set("adim", String(adimiSinirla(n)));
          return y;
        },
        { replace: true },
      );
    },
    [setArama],
  );

  // Adım değişince başa dön: mobilde uzun bir adımdan sonra yeni soru ekranın
  // dışında kalıyordu.
  useEffect(() => {
    govdeRef.current?.scrollIntoView?.({ block: "start" });
  }, [adimNo]);

  const dis: DisDurum = useMemo(
    () => ({
      avatarUrl: kullanici.data?.avatar_url ?? null,
      belgeVar: (egitimler.data ?? []).some(
        (e) => !!e.document_url || !!e.verification_code,
      ),
      telefonDogrulandi: !!kullanici.data?.phone_verified,
    }),
    [kullanici.data, egitimler.data],
  );

  const guncelle = useCallback((yama: Partial<Durum>) => {
    setDurum((p) => ({ ...p, ...yama }));
    setHata(null);
  }, []);

  const alanaOdaklan = (alan?: string) => {
    if (!alan) return;
    const el = govdeRef.current?.querySelector<HTMLElement>(
      `[data-alan="${alan}"]`,
    );
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollIntoView?.({ block: "center" });
      el.focus?.();
    });
  };

  /** Adımın gövdesini sunucuya yazar; hata olursa adımda kalınır. */
  const adimiKaydet = async (): Promise<boolean> => {
    if (!adim.yama) return true;
    const yama = adim.yama(durum);
    try {
      await kaydet.mutateAsync(yama);
      setKaydedilenYamalar((p) => ({
        ...p,
        [adim.anahtar]: JSON.stringify(yama),
      }));
      return true;
    } catch (e) {
      setHata({ mesaj: getErrorMessage(e, "Kaydedilemedi, tekrar dene.") });
      return false;
    }
  };

  const ileri = async () => {
    // Düğme DOĞRULAMAYLA KİLİTLENMEZ (bkz. __guards__/gonderDugmesi.test.ts):
    // kullanıcı basar, eksiği burada okur ve odak eksik alana gider.
    const bulunan = adim.dogrula?.(durum, dis) ?? null;
    if (bulunan) {
      setHata(bulunan);
      alanaOdaklan(bulunan.alan);
      return;
    }
    if (!(await adimiKaydet())) return;
    if (adimNo < SON_ADIM) gitAdim(adimNo + 1);
  };

  // İsteğe bağlı adımı atlarken kayıt çalıştırılmaz ve hata temizlenir:
  // örneğin bozuk bir tanıtım videosu bağlantısı kullanıcıyı adımda kilitlemez.
  const atla = () => {
    setHata(null);
    gitAdim(adimNo + 1);
  };

  /**
   * "Kaydet ve çık" geçerli adımı kaydedip panoya (`/genel-bakis`) döner.
   *
   * Eksik doğrulama veya isteğe bağlı alandaki geçersiz taslak kullanıcıyı
   * çıkışta ASLA kilitlemez: isteğe bağlı geçersiz video bağlantısı temizlenip
   * kalan alanlar kaydedilmeye çalışılır ve panoya temiz çıkış yapılır.
   */
  const kaydetVeCik = async () => {
    const dogrulamaHatasi = adim.dogrula?.(durum, dis) ?? null;
    if (adim.yama && !dogrulamaHatasi) {
      const yama = adim.yama(durum);
      try {
        await kaydet.mutateAsync(yama);
        setKaydedilenYamalar((p) => ({
          ...p,
          [adim.anahtar]: JSON.stringify(yama),
        }));
      } catch {
        if (adim.anahtar === "fotograf" && durum.introVideoUrl.trim()) {
          try {
            const temizYama = { ...yama, intro_video_url: null };
            await kaydet.mutateAsync(temizYama);
            setDurum((p) => ({ ...p, introVideoUrl: "" }));
            setKaydedilenYamalar((p) => ({
              ...p,
              [adim.anahtar]: JSON.stringify(temizYama),
            }));
          } catch {
            // Ağ hatasında bile kullanıcıyı sihirbazda kilitleme.
          }
        }
      }
    }
    navigate(ROUTES.bookings);
  };

  const gonder = async () => {
    if (!(await adimiKaydet())) return;
    try {
      await yayinla.mutateAsync();
      setBitti(true);
    } catch (e) {
      setHata({ mesaj: getErrorMessage(e, "İlan yayına gönderilemedi.") });
    }
  };

  if (profil.isLoading || kullanici.isLoading) {
    return <FullScreenSpinner />;
  }

  if (profil.isError || !profil.data) {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <p className="text-[15px] leading-relaxed text-slate-600">
          İlan bilgilerin yüklenemedi. Bağlantını kontrol edip tekrar
          deneyebilirsin.
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <PlainButton
            onClick={() => void profil.refetch()}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-marka px-5 text-[14px] font-semibold text-marka-fg transition hover:bg-marka-hover sm:w-auto"
          >
            Tekrar dene
          </PlainButton>
          <Link
            to={ROUTES.bookings}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 px-5 text-[14px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:w-auto"
          >
            Panoya dön
          </Link>
        </div>
      </div>
    );
  }

  const zatenGonderildi =
    profil.data.status === TutorStatus.PENDING_APPROVAL ||
    profil.data.status === TutorStatus.APPROVED;

  if (bitti || zatenGonderildi) {
    return (
      <>
        <Seo title="İlanın hazır" noindex />
        <Tebrikler
          id={profil.data.id}
          slug={profil.data.slug}
          urlSlug={profil.data.url_slug}
          ad={profil.data.headline || profil.data.full_name}
          onayBekliyor={profil.data.status !== TutorStatus.APPROVED}
        />
      </>
    );
  }

  const Bilesen = ADIM_BILESENI[adim.anahtar];
  const sonAdim = adimNo === SON_ADIM;
  const bekliyor = kaydet.isPending || yayinla.isPending;
  // Otomatik odak yalnız işaretçili ekranda: dokunmatikte klavye açılıp
  // sorunun kendisini örtüyor.
  const odakla =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: fine)").matches === true;

  // FormFields kullanan adımlar hatayı doğrudan ilgili alanın altında
  // `role="alert"` ile gösterir; aynı metni altta ikinci kez basmıyoruz.
  const alanIciHata =
    Boolean(hata) &&
    (adim.anahtar === "baslik" ||
      adim.anahtar === "yontem" ||
      adim.anahtar === "hakkinda" ||
      adim.anahtar === "ucret" ||
      adim.anahtar === "fotograf" ||
      (adim.anahtar === "yer" && hata?.alan === "ilce"));

  return (
    <div className="min-h-screen bg-white">
      <Seo title="İlanını oluştur" noindex />
      <IlerlemeSeridi adimNo={adimNo} />

      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-2">
        <AdimHaritasi adimNo={adimNo} enUzak={enUzak} git={gitAdim} />
        <PlainButton
          onClick={kaydetVeCik}
          disabled={bekliyor}
          className="flex min-h-[44px] shrink-0 items-center rounded-lg px-1 text-[13px] font-medium text-slate-500 underline underline-offset-4 transition hover:text-slate-800 disabled:opacity-60"
        >
          Kaydet ve çık
        </PlainButton>
      </header>

      <main
        ref={govdeRef}
        className="mx-auto max-w-5xl px-5 pb-40 pt-6 sm:pb-16 sm:pt-10 lg:pt-14"
      >
        <IkiKolon
          bilgi={
            adim.ipucu || adim.ornekler?.length || adim.hatirlatma ? (
              <BilgiKarti
                ipucu={adim.ipucu}
                ornekler={adim.ornekler}
                hatirlatma={adim.hatirlatma}
                ad={kullanici.data?.full_name?.split(" ")[0]}
              />
            ) : null
          }
        >
          <AdimGovde
            baslik={adim.baslik}
            vurgu={adim.vurgu}
            altBaslik={adim.altBaslik}
          >
            <Bilesen
              d={durum}
              guncelle={guncelle}
              dis={dis}
              odakla={odakla}
              gitAdim={gitAdim}
              hata={hata?.mesaj ?? null}
              hataAlani={hata?.alan}
            />
          </AdimGovde>

          {hata && !alanIciHata && <AdimHatasi mesaj={hata.mesaj} />}

          {/*
            TEK kopya. Çubuk mobilde ekranın altına sabitlenir, sm'den itibaren
            akışa döner (`fixed … sm:static`). İki ayrı kopya render etmek
            DOM'da iki "İleri" düğmesi bırakır ve ekran okuyucu ikisini de okur.
          */}
          <div className="mt-10">
            <AksiyonCubugu
              geri={adimNo > 0 ? () => gitAdim(adimNo - 1) : undefined}
              ileri={sonAdim ? gonder : ileri}
              ileriEtiket={
                sonAdim
                  ? "Yayına gönder"
                  : `Sırada: ${ADIMLAR[adimNo + 1].kisaAd}`
              }
              bekliyor={bekliyor}
              atla={adim.atlanabilir && !sonAdim ? atla : undefined}
            />
          </div>
        </IkiKolon>
      </main>
    </div>
  );
}
