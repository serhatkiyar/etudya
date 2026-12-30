import { FormEvent, ReactNode, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DashboardShell } from "@/components/DashboardShell";
import { ProfileCompleteness } from "@/components/ProfileCompleteness";
import { ProfilFotografi } from "@/components/ProfilFotografi";
import { EducationSection } from "@/components/EducationSection";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { MapPicker } from "@/components/MapPicker";
import { ADANA_DISTRICTS } from "@/lib/districts";
import {
  PROFILIM_BOLUMLERI,
  ROUTES,
  ilanYolu,
  type ProfilimBolumu,
} from "@/lib/routes";
import { ErrorState } from "@/components/admin/ui/PageState";
import {
  useMyTutorProfile,
  useUpdateTutorProfile,
} from "@/hooks/useTutorProfile";
import { getErrorMessage } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { DersSecici } from "@/components/tutor/DersSecici";
import { VideoAlani } from "@/components/tutor/VideoYukleme";
import {
  VideoGereksinimleriKarti,
  VideoGereksinimleriKutusu,
} from "@/components/tutor/VideoGereksinimleri";
import { Modal } from "@/components/ui/Modal";
import {
  OutlinedInput,
  OutlinedSelect,
  OutlinedTextarea,
} from "@/components/ui/FormFields";
import { ProBadge } from "@/components/tutor/ProEntitlements";
import { PRO_ABONELIK_ACIK } from "@/lib/ozellikBayraklari";
import { useLevelScales, useSubjects } from "@/hooks/useSubjects";
import type { Ders } from "@/api/subjects";
import { WEEKDAYS_LONG, hhmmToMin, minToHHMM } from "@/lib/availability";
import { toast } from "@/store/toastStore";
import {
  TeachingMode,
  TutorStatus,
  type Availability,
  type TutorOut,
  type TutorProfileUpdate,
} from "@/types";
import { BASLIK_EN_AZ_KELIME, kelimeSay } from "@/lib/metin";
import {
  ACIKLAMA,
  BOLUM_BASLIGI,
  DUGME_BIRINCIL,
  DUGME_SATIR_BIRINCIL,
  DUGME_SATIR_IKINCIL,
  ETIKET,
  KART,
  KUCUK_ACIKLAMA,
  METIN_BAGLANTI,
  SAYFA_BASLIGI,
} from "@/components/pano/stil";

/*
 * PROFİLİM — Preply "My profile" düzeni (24 Eyl 2026, kullanıcı kararı).
 *
 * Preply'da profil tek uzun form değil: solda bölüm menüsü (Hakkında,
 * Fotoğraf, Açıklama, Video, Dersler, Ücretlendirme, Arka plan), ortada
 * seçili bölümün formu ve kendi "Kaydet"i, sağda profil kartı ("Profili ön
 * izle", "Profili paylaş"). Aynı düzen burada; Preply'da olmayan ama bizde
 * çalışan alanlar (müsaitlik, konum, ilk ders ücretsiz, öne çıkarma) kendi
 * bölümlerinde duruyor.
 *
 * Her bölüm kendi durumunu taşır ve YALNIZ kendi alanlarını gönderir
 * (`PATCH /tutors/me` `exclude_unset` ile kısmi günceller). Bölüm
 * değiştirilince kaydedilmemiş değişiklik düşer — Preply'da da her bölüm ayrı
 * sayfadır.
 */

const BOLUM_ETIKETI: Record<ProfilimBolumu, string> = {
  hakkinda: "Hakkında",
  fotograf: "Fotoğraf",
  aciklama: "Açıklama",
  video: "Video",
  dersler: "Dersler",
  ucret: "Ücretlendirme",
  musaitlik: "Müsaitlik",
  egitim: "Eğitim",
};

const MODES = [
  { value: TeachingMode.ONLINE, label: "Uzaktan" },
  { value: TeachingMode.IN_PERSON, label: "Yüzyüze" },
  { value: TeachingMode.BOTH, label: "Her ikisi" },
] as const;

/* ─── ortak stiller ──────────────────────────────────── */

const labelCls = `mb-2 block ${ETIKET}`;

/* ─── sayfa ──────────────────────────────────────────── */

export default function TutorSettings() {
  const { data, isLoading, isError, error, refetch } = useMyTutorProfile();
  const [aramaParam, setAramaParam] = useSearchParams();
  const [kirli, setKirli] = useState(false);
  const [bekleyenBolum, setBekleyenBolum] = useState<ProfilimBolumu | null>(null);
  const istenen = aramaParam.get("bolum") ?? "";
  const aktif: ProfilimBolumu = (PROFILIM_BOLUMLERI as readonly string[]).includes(istenen)
    ? (istenen as ProfilimBolumu)
    : "hakkinda";
  const bolumDegistir = (bolum: ProfilimBolumu) => {
    setKirli(false);
    setBekleyenBolum(null);
    const yeni = new URLSearchParams(aramaParam);
    yeni.set("bolum", bolum);
    setAramaParam(yeni);
  };
  const bolumAc = (bolum: ProfilimBolumu) => {
    if (bolum === aktif) return;
    if (kirli) {
      setBekleyenBolum(bolum);
      return;
    }
    bolumDegistir(bolum);
  };

  return (
    <DashboardShell title="Profilim" genislik="orta">
      <div className="px-1 pb-16 pt-2 sm:px-2">
        <h1 className={`mb-6 ${SAYFA_BASLIGI}`}>Profilim</h1>

        {isLoading || !data ? (
          isError ? (
            <ErrorState
              description={getErrorMessage(error, "Profilin yüklenemedi.")}
              onRetry={() => void refetch()}
            />
          ) : (
            <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
              <div className="h-72 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-96 animate-pulse rounded-lg bg-slate-100" />
              <div className="hidden h-48 animate-pulse rounded-lg bg-slate-100 lg:block" />
            </div>
          )
        ) : (
          <div className="grid gap-8 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
              {/* ── Sol: bölüm menüsü (Ayarlar'daki rayla aynı) ── */}
              <nav
                aria-label="Profil bölümleri"
                className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:sticky lg:top-24 lg:h-fit lg:flex-col lg:gap-3 lg:overflow-visible lg:pb-0"
              >
                {PROFILIM_BOLUMLERI.map((b) => {
                  const secili = b === aktif;
                  return (
                    <button
                      key={b}
                      type="button"
                      aria-current={secili ? "page" : undefined}
                      onClick={() => bolumAc(b)}
                      className={`relative flex shrink-0 items-center whitespace-nowrap px-4 py-2 text-left text-base font-semibold leading-6 transition lg:w-full lg:py-0 ${
                        secili
                          ? "text-slate-900 after:absolute after:inset-x-4 after:bottom-0 after:h-1 after:bg-marka after:content-[''] lg:after:inset-x-auto lg:after:inset-y-0 lg:after:left-0 lg:after:h-auto lg:after:w-1"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {BOLUM_ETIKETI[b]}
                    </button>
                  );
                })}
              </nav>

              {/* ── Orta: seçili bölüm. `key` bölüm değişince formu sıfırlar. ── */}
              <section
                key={aktif}
                className="min-w-0"
                onChangeCapture={() => setKirli(true)}
                onSubmitCapture={() => setKirli(false)}
              >
                {aktif === "hakkinda" && <HakkindaBolumu tutor={data} />}
                {aktif === "fotograf" && <FotografBolumu tutor={data} />}
                {aktif === "aciklama" && <AciklamaBolumu tutor={data} />}
                {aktif === "video" && <VideoBolumu tutor={data} />}
                {aktif === "dersler" && <DerslerBolumu tutor={data} />}
                {aktif === "ucret" && <UcretBolumu tutor={data} />}
                {aktif === "musaitlik" && <MusaitlikBolumu tutor={data} />}
                {aktif === "egitim" && (
                  <BolumKabugu
                    baslik="Eğitim ve belgeler"
                    aciklama={
                      <>
                        Okulun profilinde görünür. Yüklediğin diploma veya belge{" "}
                        <strong className="font-semibold text-slate-900">
                          profilinde gösterilmez
                        </strong>
                        ; yalnız doğrulama için kullanılır. Onaylanınca profilinde
                        "Diploması Doğrulandı" rozeti çıkar.
                      </>
                    }
                  >
                    <EducationSection editable bare withDocument />
                  </BolumKabugu>
                )}
              </section>

              {/* ── Sağ: profil kartı ve profile bağlı sayfalar ── */}
              <aside className="space-y-4 lg:sticky lg:top-24 lg:h-fit">
                {aktif === "video" && <VideoGereksinimleriKutusu className="hidden lg:block" />}
                <ProfilKarti tutor={data} />
                <ProfileCompleteness tutor={data} showLink={false} />

                {/* ÖNE ÇIKAR — `/ilanimi-one-cikar` sayfasının TEK girişi.
                    Silinirse rota ayakta kalır ama öğretmen oraya gidemez.
                    Nöbetçi: `panoSeridi.test.tsx`. */}
                {data.status === TutorStatus.APPROVED ? (
                  <Link
                    to={ROUTES.tutorPromotion}
                    className={`block transition hover:bg-slate-50 ${KART}`}
                  >
                    <span className={`block ${ETIKET}`}>Profilini öne çıkar</span>
                    <span className={`mt-1 block ${KUCUK_ACIKLAMA}`}>
                      Arama sonuçlarının üstünde "Reklam" etiketiyle görün.
                    </span>
                  </Link>
                ) : (
                  // Yayında olmayan profile paket satılamaz (backend 409).
                  <div className={KART}>
                    <span className={`block ${ETIKET}`}>Profilini öne çıkar</span>
                    <span className={`mt-1 block ${KUCUK_ACIKLAMA}`}>
                      Profilin yayına girince paket alabilirsin.
                    </span>
                  </div>
                )}

                {/* DEĞERLENDİRMELER — sayfanın TEK girişi (18 Eyl 2026). */}
                <Link
                  to={ROUTES.tutorReviews}
                  className={`block transition hover:bg-slate-50 ${KART}`}
                >
                  <span className={`block ${ETIKET}`}>Değerlendirmeler</span>
                  <span className={`mt-1 block ${KUCUK_ACIKLAMA}`}>
                    Öğrencilerinin yorumlarını gör.
                  </span>
                </Link>
              </aside>
            </div>
        )}
      </div>

      <Modal
        open={bekleyenBolum !== null}
        onClose={() => setBekleyenBolum(null)}
        title="Kaydedilmemiş değişikliklerin var"
        description="Başka bir bölüme geçersen bu bölümdeki kaydedilmemiş düzenlemelerin silinir."
      >
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className={DUGME_SATIR_IKINCIL}
            onClick={() => setBekleyenBolum(null)}
          >
            Burada kal
          </button>
          <button
            type="button"
            className={DUGME_SATIR_BIRINCIL}
            onClick={() => {
              if (bekleyenBolum) bolumDegistir(bekleyenBolum);
            }}
          >
            Değişiklikleri sil ve geç
          </button>
        </div>
      </Modal>
    </DashboardShell>
  );
}

/* ─── sağ profil kartı ───────────────────────────────── */

function ProfilKarti({ tutor }: { tutor: TutorOut }) {
  const { data: user } = useCurrentUser();
  const yayinda = tutor.status === TutorStatus.APPROVED;
  const yol = ilanYolu(tutor);
  const ad = user?.full_name ?? "";

  const baglantiyiKopyala = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${yol}`);
      toast.success("Profil bağlantın kopyalandı.");
    } catch {
      toast.error("Bağlantı kopyalanamadı.");
    }
  };

  return (
    <div className={KART}>
      <div className="flex items-center gap-4">
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt=""
            className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-lg font-bold text-slate-500 ring-1 ring-slate-200">
            {ad.charAt(0).toLocaleUpperCase("tr")}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className={`min-w-0 truncate ${ETIKET}`}>{ad}</p>
            {PRO_ABONELIK_ACIK && tutor.is_pro && <ProBadge size="xs" />}
          </div>
          {PRO_ABONELIK_ACIK && (
            <Link
              to={tutor.is_pro ? `${ROUTES.settings}?bolum=billing` : ROUTES.pricing}
              state={tutor.is_pro ? undefined : { from: ROUTES.tutorListing }}
              className="mt-0.5 inline-block text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-slate-900"
            >
              {tutor.is_pro ? "Pro planı yönet" : "Pro'ya geç"}
            </Link>
          )}
        </div>
      </div>
      {/* Herkese açık sayfa yalnız yayındaki profili gösterir
          (`search_service.get_tutor_public`); diğer durumlarda 404 olurdu. */}
      {yayinda ? (
        <div className="mt-4 flex flex-col gap-2">
          <a href={yol} target="_blank" rel="noreferrer" className={`w-full ${DUGME_SATIR_IKINCIL}`}>
            Profilini gör
          </a>
          <button type="button" onClick={baglantiyiKopyala} className={`h-10 w-full ${METIN_BAGLANTI}`}>
            Bağlantıyı kopyala
          </button>
        </div>
      ) : (
        <p className={`mt-4 ${KUCUK_ACIKLAMA}`}>
          Profilin yayına girince öğrencilerin gördüğü hâlini buradan açabilirsin.
        </p>
      )}
    </div>
  );
}

/* ─── bölüm kabuğu ve kaydetme ───────────────────────── */

function BolumKabugu({
  baslik,
  aciklama,
  children,
}: {
  baslik: string;
  aciklama?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <h2 className={BOLUM_BASLIGI}>{baslik}</h2>
      {aciklama && <p className={`mt-2 ${ACIKLAMA}`}>{aciklama}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

/** Onay sürecindeki profil düzenlenemez (sunucu 409 döner). */
const duzenlenebilir = (t: TutorOut) => t.status !== TutorStatus.PENDING_APPROVAL;

function useBolumKaydet() {
  const update = useUpdateTutorProfile();
  const kaydet = (payload: TutorProfileUpdate) =>
    update.mutate(payload, {
      onSuccess: () => toast.success("Kaydedildi."),
      onError: (err) => toast.error(getErrorMessage(err, "Kaydedilemedi.")),
    });
  return { kaydet, kaydediliyor: update.isPending };
}

function KaydetDugmesi({ tutor, kaydediliyor }: { tutor: TutorOut; kaydediliyor: boolean }) {
  return (
    <div className="pt-2">
      {!duzenlenebilir(tutor) && (
        <p className="mb-3 text-sm leading-5 text-amber-700">
          Profilin onay sürecinde; bu sırada değişiklik kaydedilemez.
        </p>
      )}
      <button
        type="submit"
        disabled={!duzenlenebilir(tutor) || kaydediliyor}
        className={DUGME_BIRINCIL}
      >
        {kaydediliyor ? "Kaydediliyor…" : "Kaydet"}
      </button>
    </div>
  );
}

/* ─── Hakkında ───────────────────────────────────────── */

function HakkindaBolumu({ tutor }: { tutor: TutorOut }) {
  const uid = useId();
  const { data: user } = useCurrentUser();
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const acik = duzenlenebilir(tutor);
  const [teachingMode, setTeachingMode] = useState<TeachingMode | "">(tutor.teaching_mode ?? "");
  const [district, setDistrict] = useState(tutor.district ?? "");
  const [locationText, setLocationText] = useState(tutor.location_text ?? "");
  const [lat, setLat] = useState<number | null>(tutor.location_lat ?? null);
  const [lng, setLng] = useState<number | null>(tutor.location_lng ?? null);

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    kaydet({
      teaching_mode: teachingMode || null,
      district: district || null,
      location_text: locationText.trim() || null,
      location_lat: lat,
      location_lng: lng,
    });
  };

  return (
    <BolumKabugu
      baslik="Hakkında"
      aciklama="Öğrencilerin seni nerede ve nasıl ders alabileceklerini buradan görür."
    >
      <form onSubmit={gonder} className="space-y-6">
        <div>
          <span className={labelCls}>Adın soyadın</span>
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-base leading-6 text-slate-700">
            {user?.full_name ?? ""}
          </p>
          <p className={`mt-2 ${KUCUK_ACIKLAMA}`}>
            Adını, yaşını ve cinsiyetini{" "}
            <Link to={`${ROUTES.settings}?bolum=kisisel`} className={METIN_BAGLANTI}>
              Ayarlar
            </Link>{" "}
            sayfasından değiştirebilirsin.
          </p>
        </div>

        <div>
          <span className={labelCls}>Ders şekli</span>
          <div role="group" aria-label="Ders şekli" className="flex flex-wrap gap-2">
            {MODES.map((mode) => {
              const secili = teachingMode === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  disabled={!acik}
                  aria-pressed={secili}
                  onClick={() => setTeachingMode(secili ? "" : mode.value)}
                  className={secili ? DUGME_SATIR_BIRINCIL : DUGME_SATIR_IKINCIL}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <OutlinedSelect
          id={`${uid}-ilce`}
          label="İlçe"
          value={district}
          disabled={!acik}
          onChange={(e) => setDistrict(e.target.value)}
          helper="Öğrenciler aramada ilçeye göre öğretmen filtreler."
          className="cursor-pointer"
        >
          <option value="">İlçe seç (isteğe bağlı)</option>
          {/* Listede olmayan eski bir ilçe kayıtlıysa seçenek olarak kalır;
              yoksa select boş görünür ve Kaydet ilçeyi sessizce silerdi. */}
          {tutor.district && !(ADANA_DISTRICTS as readonly string[]).includes(tutor.district) && (
            <option value={tutor.district}>{tutor.district}</option>
          )}
          {ADANA_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </OutlinedSelect>

        <div>
          <OutlinedInput
            id={`${uid}-konum`}
            label="Yüz yüze ders konumu"
            type="text"
            value={locationText}
            disabled={!acik}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder="ör. Çukurova, Turgut Özal Bulvarı"
            wrapperClassName="mb-3"
          />
          <MapPicker
            initialLat={lat}
            initialLng={lng}
            readonly={!acik}
            onLocationSelect={(la, ln) => {
              setLat(la);
              setLng(ln);
            }}
          />
          <p className={`mt-2 ${KUCUK_ACIKLAMA}`}>
            {lat != null
              ? "Konumun seçili; öğrenciler \"yakınımdaki\" aramasında seni bulabilir."
              : "Haritaya dokunup ders verdiğin bölgeyi işaretle (isteğe bağlı)."}
          </p>
        </div>

        <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
      </form>

      {PRO_ABONELIK_ACIK && <DisBaglantilarBolumu tutor={tutor} />}
    </BolumKabugu>
  );
}

function DisBaglantilarBolumu({ tutor }: { tutor: TutorOut }) {
  const uid = useId();
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const isPro = Boolean(tutor.is_pro);
  const acik = duzenlenebilir(tutor) && isPro;
  const [website, setWebsite] = useState(tutor.external_links?.website ?? "");
  const [whatsapp, setWhatsapp] = useState(tutor.external_links?.whatsapp ?? "");
  const [instagram, setInstagram] = useState(tutor.external_links?.instagram ?? "");
  const [youtube, setYoutube] = useState(tutor.external_links?.youtube ?? "");
  const [linkedin, setLinkedin] = useState(tutor.external_links?.linkedin ?? "");
  const [xUrl, setXUrl] = useState(tutor.external_links?.x ?? "");

  const kaydetBaglantilar = (e: FormEvent) => {
    e.preventDefault();
    kaydet({
      external_links: {
        website: website.trim() || null,
        whatsapp: whatsapp.trim() || null,
        instagram: instagram.trim() || null,
        youtube: youtube.trim() || null,
        linkedin: linkedin.trim() || null,
        x: xUrl.trim() || null,
      },
    });
  };

  return (
    <div className="mt-10 border-t border-slate-200 pt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Dış Bağlantılar (Web sitesi, WhatsApp ve Sosyal Medya)
          </h3>
          <ProBadge size="xs" />
        </div>
        {!isPro && (
          <Link
            to={ROUTES.pricing}
            state={{ from: ROUTES.tutorListing }}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Pro&apos;ya geç
          </Link>
        )}
      </div>
      <p className={`mt-1.5 ${KUCUK_ACIKLAMA}`}>
        {isPro
          ? "Bu bağlantılar herkese açık eğitmen profilinde görüntülenir."
          : "Web siteni, WhatsApp ve sosyal medya bağlantılarını profilinde paylaşmak için Etudya Pro'ya geçebilirsin."}
      </p>

      <form onSubmit={kaydetBaglantilar} className="mt-5 grid gap-4 sm:grid-cols-2">
        <OutlinedInput
          id={`${uid}-web`}
          label="Web sitesi"
          type="url"
          value={website}
          disabled={!acik}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://ornek.com"
        />
        <OutlinedInput
          id={`${uid}-wa`}
          label="WhatsApp"
          type="text"
          value={whatsapp}
          disabled={!acik}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="https://wa.me/905321234567 veya +905321234567"
        />
        <OutlinedInput
          id={`${uid}-ig`}
          label="Instagram"
          type="url"
          value={instagram}
          disabled={!acik}
          onChange={(e) => setInstagram(e.target.value)}
          placeholder="https://instagram.com/kullaniciadi"
        />
        <OutlinedInput
          id={`${uid}-yt`}
          label="YouTube"
          type="url"
          value={youtube}
          disabled={!acik}
          onChange={(e) => setYoutube(e.target.value)}
          placeholder="https://youtube.com/@kanal"
        />
        <OutlinedInput
          id={`${uid}-li`}
          label="LinkedIn"
          type="url"
          value={linkedin}
          disabled={!acik}
          onChange={(e) => setLinkedin(e.target.value)}
          placeholder="https://linkedin.com/in/kullaniciadi"
        />
        <OutlinedInput
          id={`${uid}-x`}
          label="X (Twitter)"
          type="url"
          value={xUrl}
          disabled={!acik}
          onChange={(e) => setXUrl(e.target.value)}
          placeholder="https://x.com/kullaniciadi"
        />
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={!acik || kaydediliyor}
            className={DUGME_BIRINCIL}
          >
            {kaydediliyor ? "Kaydediliyor…" : "Dış bağlantıları kaydet"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ─── Fotoğraf ───────────────────────────────────────── */

const FOTOGRAF_IPUCLARI = [
  "Yüzün kameraya baksın",
  "Başın ve omuzların kadrajda olsun",
  "Kadrajın ortasında, dik dur",
  "Yüzün ve gözlerin net görünsün",
  "Fotoğrafta yalnız sen ol",
  "Net, renkli ve filtresiz bir fotoğraf seç",
  "Logo, telefon ya da e-posta ekleme",
];

function FotografBolumu({ tutor }: { tutor: TutorOut }) {
  const { data: user } = useCurrentUser();
  return (
    <BolumKabugu
      baslik="Profil fotoğrafı"
      aciklama="Arama sonuçlarında ve profilinde öğrencilerin ilk gördüğü şey bu fotoğraf. Değiştirmek için üstüne gel."
    >
      <div className="flex items-center gap-5 rounded-lg border border-slate-200 p-5">
        <ProfilFotografi boyutClass="h-28 w-28" />
        <div className="min-w-0">
          <p className={`truncate ${ETIKET}`}>{user?.full_name ?? ""}</p>
          {(tutor.subjects?.length ?? 0) > 0 && (
            <p className={`mt-1 ${KUCUK_ACIKLAMA}`}>{tutor.subjects!.join(", ")}</p>
          )}
        </div>
      </div>

      <h3 className={`mt-8 ${ETIKET}`}>İyi bir profil fotoğrafı için</h3>
      <ul className="mt-3 space-y-2">
        {FOTOGRAF_IPUCLARI.map((m) => (
          <li key={m} className={`flex gap-3 ${ACIKLAMA}`}>
            <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
            {m}
          </li>
        ))}
      </ul>
    </BolumKabugu>
  );
}

/* ─── Açıklama ───────────────────────────────────────── */

function AciklamaBolumu({ tutor }: { tutor: TutorOut }) {
  const uid = useId();
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const acik = duzenlenebilir(tutor);
  const [bio, setBio] = useState(tutor.bio ?? "");
  const [lessonInfo, setLessonInfo] = useState(tutor.lesson_info ?? "");
  const [headline, setHeadline] = useState(tutor.headline ?? "");
  const kelime = kelimeSay(headline);
  const kisa = kelime < BASLIK_EN_AZ_KELIME;

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    if (kisa) {
      toast.error(`Başlığın en az ${BASLIK_EN_AZ_KELIME} sözcük olmalı (şu an ${kelime}).`);
      return;
    }
    kaydet({
      bio: bio.trim() || null,
      lesson_info: lessonInfo.trim() || null,
      headline: headline.trim() || null,
    });
  };

  return (
    <BolumKabugu
      baslik="Profil açıklaması"
      aciklama="Bu yazılar profilinde görünür. Telefon, e-posta gibi iletişim bilgileri otomatik gizlenir."
    >
      <form onSubmit={gonder} className="space-y-8">
        <OutlinedTextarea
          id={`${uid}-bio`}
          label="1. Kendini tanıt"
          rows={6}
          disabled={!acik}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Merhaba, ben … 6 yıldır lise öğrencilerine matematik dersi veriyorum…"
          helper="Kim olduğunu, ne kadar süredir ders verdiğini ve bu işi neden sevdiğini anlat."
        />

        <OutlinedTextarea
          id={`${uid}-ders`}
          label="2. Derslerin nasıl geçiyor"
          rows={6}
          maxLength={2000}
          disabled={!acik}
          value={lessonInfo}
          onChange={(e) => setLessonInfo(e.target.value)}
          placeholder="İlk derste seviyeni ölçüp sana özel bir çalışma planı çıkarıyoruz…"
          helper="Hangi seviyelere ve sınavlara hazırladığını, ilk derste neler yaptığını ve hangi kaynakları kullandığını yaz."
        />

        <div>
          <OutlinedInput
            id={`${uid}-baslik`}
            label="3. Dikkat çeken bir başlık"
            type="text"
            maxLength={255}
            disabled={!acik}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="ör. 8 yıllık deneyimle TYT-AYT matematik, konu anlatımı ve soru çözümü"
            helper="Arama sonuçlarında adının altında çıkan cümle. Branşını, sınav türünü ve deneyimini içersin."
          />
          <p className={`mt-2 ${kisa ? "text-sm leading-5 text-amber-700" : KUCUK_ACIKLAMA}`}>
            {kisa
              ? `En az ${BASLIK_EN_AZ_KELIME} sözcük gerekli, şu an ${kelime}.`
              : `${kelime} sözcük`}
          </p>
        </div>

        <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
      </form>
    </BolumKabugu>
  );
}

/* ─── Video ──────────────────────────────────────────── */

function VideoBolumu({ tutor }: { tutor: TutorOut }) {
  const uid = useId();
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const acik = duzenlenebilir(tutor);
  const [url, setUrl] = useState(tutor.intro_video_url ?? "");
  // Preply düzeni: YouTube/Vimeo ayrı sekme değil, "Bağlantı yerleştir"
  // satırı. Yalnız bağlantı videosu olan öğretmende form açık gelir.
  const [baglantiAcik, setBaglantiAcik] = useState(Boolean(tutor.intro_video_url && !tutor.intro_video));
  const [degistirOnayi, setDegistirOnayi] = useState(false);

  const linkKaydet = () => kaydet({ intro_video_url: url.trim() || null });
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    // Tek kaynak kuralı: bağlantı kaydedilince yüklenmiş aktif video kalkar —
    // sunucu bunu sessizce yapar, o yüzden burada açıkça sorulur.
    if (url.trim() && tutor.intro_video) {
      setDegistirOnayi(true);
      return;
    }
    linkKaydet();
  };

  const baglantiSlot = (
    <div>
      <p className={ACIKLAMA}>
        YouTube ya da Vimeo&apos;da hazır bir videon mu var?{" "}
        <button
          type="button"
          className={`${METIN_BAGLANTI} inline-block py-2.5 -my-2.5 focus-visible:outline-none [&:focus-visible>span]:rounded-sm [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-marka-focus [&:focus-visible>span]:ring-offset-2`}
          aria-expanded={baglantiAcik}
          aria-controls={`${uid}-baglanti`}
          onClick={() => setBaglantiAcik((v) => !v)}
        >
          <span>Bağlantı yerleştir</span>
        </button>
      </p>
      {baglantiAcik && (
        <form id={`${uid}-baglanti`} onSubmit={gonder} className="mt-4 space-y-4">
          <OutlinedInput
            id={`${uid}-video`}
            label="Video bağlantısı"
            type="url"
            disabled={!acik}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            helper="Boş bırakıp kaydedersen bağlantı kaldırılır."
          />
          <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
        </form>
      )}
    </div>
  );

  return (
    <BolumKabugu baslik="Tanıtım videosu">
      <div className="space-y-6">
        <div>
          <p className="text-lg font-semibold leading-7 text-slate-900">
            En fazla 2 dakikalık, yatay çekilmiş bir video ekle
          </p>
          <p className={`mt-2 ${ACIKLAMA}`}>
            Kendini ve dersini kısaca tanıt; video profilinin en üstünde oynatılır.
          </p>
        </div>

        <VideoAlani
          tutor={tutor}
          acik={acik}
          // Telefonda gereksinimler oynatıcının altında dokunulabilir kart;
          // masaüstünde sağ sütundaki kutu (bkz. sayfa `aside`).
          ortaSlot={<VideoGereksinimleriKarti className="lg:hidden" />}
          baglantiSlot={baglantiSlot}
        />
      </div>

      <Modal
        open={degistirOnayi}
        onClose={() => setDegistirOnayi(false)}
        title="Yüklediğin video kaldırılacak"
        description="Bağlantı kaydedilince profilinde yüklediğin video yerine bu bağlantı oynatılır. Devam edilsin mi?"
      >
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={DUGME_SATIR_IKINCIL} onClick={() => setDegistirOnayi(false)}>
            Vazgeç
          </button>
          <button
            type="button"
            className={DUGME_SATIR_BIRINCIL}
            onClick={() => {
              setDegistirOnayi(false);
              linkKaydet();
            }}
          >
            Bağlantıyı kaydet
          </button>
        </div>
      </Modal>
    </BolumKabugu>
  );
}

/* ─── Dersler ────────────────────────────────────────── */

function DerslerBolumu({ tutor }: { tutor: TutorOut }) {
  const { kaydet, kaydediliyor } = useBolumKaydet();
  // Öğretmen TAM kataloğu görür: branşını bildiremeyen öğretmen arzdan düşer.
  const {
    data: katalog,
    isLoading: katalogYukleniyor,
    isError: katalogHata,
    refetch: katalogYenile,
  } = useSubjects("secim");
  const {
    data: merdivenler,
    isLoading: merdivenYukleniyor,
    isError: merdivenHata,
    refetch: merdivenYenile,
  } = useLevelScales();
  const [subjects, setSubjects] = useState<string[]>(tutor.subjects ?? []);
  // {subject_id: [level_id]} — ders başına verilen seviyeler.
  const [levels, setLevels] = useState<Record<number, number[]>>(() =>
    Object.fromEntries(
      Object.entries(tutor.subject_levels ?? {}).map(([k, v]) => [Number(k), v])
    )
  );

  const toggleSubject = (ders: Ders) => {
    setSubjects((prev) =>
      prev.includes(ders.name) ? prev.filter((s) => s !== ders.name) : [...prev, ders.name]
    );
    // Ders kaldırılınca seviyeleri de gider (sunucu da temizliyor).
    setLevels((prev) => {
      if (!prev[ders.id]) return prev;
      const { [ders.id]: _cikan, ...kalan } = prev;
      return kalan;
    });
  };

  const toggleLevel = (dersId: number, levelId: number) =>
    setLevels((prev) => {
      const mevcut = prev[dersId] ?? [];
      return {
        ...prev,
        [dersId]: mevcut.includes(levelId)
          ? mevcut.filter((l) => l !== levelId)
          : [...mevcut, levelId],
      };
    });

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    // Seviyeler branşlara bağlı: ikisi hep birlikte gönderilir.
    kaydet({
      subjects,
      subject_levels: Object.entries(levels)
        .filter(([, lv]) => lv.length > 0)
        .map(([sid, lv]) => ({ subject_id: Number(sid), level_ids: lv })),
    });
  };

  return (
    <BolumKabugu
      baslik="Verdiğin dersler"
      aciklama="Seçtiğin dersler ve seviyeler, öğrencilerin aramada seni bulmasını sağlar."
    >
      <form onSubmit={gonder} className="space-y-6">
        {katalogYukleniyor || merdivenYukleniyor ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ) : katalogHata || merdivenHata ? (
          <div
            role="alert"
            className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center"
          >
            <p className={ACIKLAMA}>Ders listesi yüklenemedi.</p>
            <button
              type="button"
              onClick={() => {
                if (katalogHata) void katalogYenile();
                if (merdivenHata) void merdivenYenile();
              }}
              className={`mt-3 ${DUGME_SATIR_IKINCIL}`}
            >
              Tekrar dene
            </button>
          </div>
        ) : (
          <DersSecici
            katalog={katalog}
            merdivenler={merdivenler}
            secili={subjects}
            seviyeler={levels}
            duzenlenebilir={duzenlenebilir(tutor)}
            onToggle={toggleSubject}
            onSeviye={toggleLevel}
          />
        )}
        <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
      </form>
    </BolumKabugu>
  );
}

/* ─── Ücretlendirme ──────────────────────────────────── */

const UCRET_EN_AZ = 250;
const UCRET_EN_COK = 5000;

function UcretBolumu({ tutor }: { tutor: TutorOut }) {
  const uid = useId();
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const acik = duzenlenebilir(tutor);
  const mevcut = parseMoney(tutor.hourly_rate);
  const [rate, setRate] = useState(mevcut !== null ? String(mevcut) : "");
  const [ilkDersUcretsiz, setIlkDersUcretsiz] = useState(tutor.first_lesson_free ?? true);

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    let ucret: number | null = null;
    if (rate.trim() !== "") {
      const n = Number(rate);
      // Aralık yayın kapısıyla aynı (`tutor_service.submit_for_approval`).
      if (!Number.isFinite(n) || n < UCRET_EN_AZ || n > UCRET_EN_COK) {
        toast.error(`Saatlik ücret ${UCRET_EN_AZ}–${UCRET_EN_COK} TL arasında olmalı.`);
        return;
      }
      ucret = n;
    }
    kaydet({ hourly_rate: ucret, first_lesson_free: ilkDersUcretsiz });
  };

  return (
    <BolumKabugu
      baslik="Ders ücretin"
      aciklama="Öğrenciler bir saatlik ders için bu ücreti öder. Ücretini istediğin zaman değiştirebilirsin."
    >
      <form onSubmit={gonder} className="space-y-6">
        <OutlinedInput
          id={`${uid}-ucret`}
          label="Saatlik ücret"
          type="number"
          min={UCRET_EN_AZ}
          max={UCRET_EN_COK}
          step={1}
          disabled={!acik}
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          placeholder="0"
          rightSlot={
            <span className="text-sm font-semibold text-slate-500">TL</span>
          }
          helper={`${UCRET_EN_AZ}–${UCRET_EN_COK} TL arasında bir ücret yaz.`}
          wrapperClassName="max-w-xs"
        />

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-4">
          <input
            type="checkbox"
            disabled={!acik}
            checked={ilkDersUcretsiz}
            onChange={(e) => setIlkDersUcretsiz(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-marka"
          />
          <span>
            <span className={`block ${ETIKET}`}>İlk ders ücretsiz</span>
            <span className={`mt-1 block ${KUCUK_ACIKLAMA}`}>
              Açıkken yeni öğrenciler seninle ilk derslerini ücretsiz alabilir ve
              profilinde "İlk ders ücretsiz" etiketi görünür.
            </span>
          </span>
        </label>

        <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
      </form>
    </BolumKabugu>
  );
}

/* ─── Müsaitlik ──────────────────────────────────────── */

function MusaitlikBolumu({ tutor }: { tutor: TutorOut }) {
  const { kaydet, kaydediliyor } = useBolumKaydet();
  const acik = duzenlenebilir(tutor);
  const [pencereler, setPencereler] = useState<Availability[]>(tutor.availability ?? []);

  const ekle = () =>
    setPencereler((p) => [...p, { weekday: 0, start_minute: 1080, end_minute: 1200 }]);
  const guncelle = (i: number, patch: Partial<Availability>) =>
    setPencereler((p) => p.map((w, idx) => (idx === i ? { ...w, ...patch } : w)));
  const sil = (i: number) => setPencereler((p) => p.filter((_, idx) => idx !== i));

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    if (pencereler.some((w) => w.end_minute <= w.start_minute)) {
      toast.error("Bitiş saati başlangıçtan sonra olmalı.");
      return;
    }
    kaydet({ availability: pencereler });
  };

  return (
    <BolumKabugu
      baslik="Haftalık müsaitlik"
      aciklama="Öğrenciler yalnız bu saatlerde ders isteyebilir; takviminde de bu saatler açık görünür."
    >
      <form onSubmit={gonder} className="space-y-6">
        <div className="space-y-3">
          {pencereler.length === 0 && (
            <p className={KUCUK_ACIKLAMA}>
              Saat eklemezsen öğrenciler herhangi bir saat için ders isteyebilir.
            </p>
          )}
          {pencereler.map((w, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <OutlinedSelect
                label="Gün"
                aria-label="Gün"
                disabled={!acik}
                value={w.weekday}
                onChange={(e) => guncelle(i, { weekday: Number(e.target.value) })}
                wrapperClassName="min-w-[150px]"
              >
                {WEEKDAYS_LONG.map((d, idx) => (
                  <option key={idx} value={idx}>
                    {d}
                  </option>
                ))}
              </OutlinedSelect>
              <OutlinedInput
                label="Başlangıç"
                type="time"
                aria-label="Başlangıç"
                step={1800}
                disabled={!acik}
                value={minToHHMM(w.start_minute)}
                onChange={(e) => guncelle(i, { start_minute: hhmmToMin(e.target.value) })}
                wrapperClassName="w-[136px]"
              />
              <span className="text-slate-400">–</span>
              <OutlinedInput
                label="Bitiş"
                type="time"
                aria-label="Bitiş"
                step={1800}
                disabled={!acik}
                value={minToHHMM(w.end_minute)}
                onChange={(e) => guncelle(i, { end_minute: hhmmToMin(e.target.value) })}
                wrapperClassName="w-[136px]"
              />
              <button
                type="button"
                disabled={!acik}
                onClick={() => sil(i)}
                aria-label="Saati sil"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
          {acik && (
            <button type="button" onClick={ekle} className={DUGME_SATIR_IKINCIL}>
              Saat ekle
            </button>
          )}
        </div>
        <KaydetDugmesi tutor={tutor} kaydediliyor={kaydediliyor} />
      </form>
    </BolumKabugu>
  );
}
