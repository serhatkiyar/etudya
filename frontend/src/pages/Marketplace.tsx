import { KART_IZGARASI } from "@/components/kartIzgarasi";
import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { limitForPage, nextPageSearch } from "@/lib/pagination";
import { DashboardShell } from "@/components/DashboardShell";
import { Seo } from "@/components/Seo";
import { AramaMobilBaslik, type FiltreCipi } from "@/components/AramaMobilBaslik";
import {
  BosAramaKurtarma,
  cinsiyetEtiketi,
  fiyatEtiketi,
  seviyeEtiketi,
  siralaEtiketi,
  sonrakiSirala,
} from "@/components/EgitmenAramaParcalari";
import { useMobil } from "@/hooks/useMedyaSorgusu";
import { useGeriDonus } from "@/hooks/useGeriDonus";
import { useSeviyeSecenekleri } from "@/hooks/useSubjects";
import { UYE_NAV, TUTOR_NAV } from "@/lib/nav";
import { TutorCard } from "@/components/TutorCard";
import { FeaturedTutorBlock } from "@/components/FeaturedTutorBlock";
import { useTutorSearch } from "@/hooks/useTutorSearch";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getErrorMessage } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";
import { useSurfaceStore } from "@/store/surfaceStore";
import { ROLE_IDS, TeachingMode } from "@/types";
import type { FeaturedTutorParams, TutorSearchParams } from "@/api/tutors";
import { MobilAramaAkisi } from "@/components/kesif/MobilAramaAkisi";
import { egitmenHapBasligi, uzaklikCipi } from "@/lib/aramaBasligi";
import { konumOzeti } from "@/lib/yerArama";
import { useAramaDurumu } from "@/hooks/useAramaDurumu";
import { EgitmenFiltreModali } from "@/components/EgitmenFiltreModali";
import { EgitmenFiltreCubugu } from "@/components/EgitmenFiltreCubugu";
import { useKonumStore } from "@/store/konumStore";
import { useYakinimdaKonum } from "@/hooks/useYakinimdaKonum";
import { bosDeger, filtreliMi } from "@/lib/urlSemasi";
import {
  EGITMEN_ARAMA,
  egitmenIstegi,
  type EgitmenAramasi,
} from "@/lib/aramaUrl";

const PER_PAGE = 20;

/* ─── options ─────────────────────────────────────────── */

const MODE_ALL = "ALL" as const;
/** Aramada yalnız iki şekil vardır; `BOTH` filtre olarak anlamsızdır. */
type AramaSekli = EgitmenAramasi["sekil"][number];

/* ─── icon helpers ─────────────────────────────────────── */

const FilterIconSvg = () => (
  /* Çizgi "ayar sürgüleri" (Airbnb'deki ikon dili): dolu huni, dolu siyah
     daireyle birlikte ağır duruyordu (kullanıcı itirazı, 16 Eyl 2026). */
  <svg
    className="h-5 w-5 shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    aria-hidden
  >
    <path d="M4 7h16M4 17h16" />
    <circle cx="9" cy="7" r="2.2" fill="white" />
    <circle cx="15" cy="17" r="2.2" fill="white" />
  </svg>
);

/* ─── main page ─────────────────────────────────────────── */

export default function Marketplace() {
  const { data: currentUser } = useCurrentUser();
  const navItems =
    currentUser?.role_id === ROLE_IDS.TUTOR
      ? TUTOR_NAV
      : currentUser?.role_id === ROLE_IDS.CLIENT
        ? UYE_NAV
        : undefined;
  /*
   * URL ↔ state `useAramaDurumu` üzerinden (Paket 2). Elle yazılmış senkron
   * bloğu üç kararı burada yeniden veriyordu (varsayılan yazılsın mı, sayfa
   * sıfırlansın mı, push mu replace mi) ve `?gender=abc` gibi çöp değerin
   * API'ye ulaşmaması da elle yazılmıştı — ikisi de artık şemada.
   */
  const { degerler, ayarla, params: searchParams } = useAramaDurumu(EGITMEN_ARAMA);
  const {
    konum,
    ders: subjects,
    sekil: modes,
    sinav: exam,
    cinsiyet: gender,
    yakinimda,
    sayfa: page,
  } = degerler;
  const district = konum.ilce;
  const yer = konum.yer;
  const q = degerler.q;
  const limit = limitForPage(page, PER_PAGE);

  const setExam = (v: string) => ayarla({ sinav: v });

  const [showFilters, setShowFilters] = useState(false);
  // Filtre ÇUBUĞUNDAKİ "Seviye" çipiyle filtre penceresi ORTAK hook kullanır.
  const seviyeMerdivenleri = useSeviyeSecenekleri(subjects);
  const [mobilAramaAcik, setMobilAramaAcik] = useState(false);
  const mobil = useMobil();
  const geriDon = useGeriDonus(ROUTES.home);

  const setSurface = useSurfaceStore((s) => s.setSurface);

  // /hesabim bağlama duyarlı navbar: son yüzey = keşif.
  useEffect(() => {
    setSurface("discover");
  }, [setSurface]);

  const konumum = useKonumStore((s) => s.konum);
  /* Adresteki "yakınımda" niyeti koordinat ister; izin yoksa bayrak düşer. */
  useYakinimdaKonum(yakinimda, () =>
    ayarla({ yakinimda: false, yaricap: undefined }, { replace: true })
  );

  const modeSegment: AramaSekli | typeof MODE_ALL = modes[0] ?? MODE_ALL;

  const params = useMemo<TutorSearchParams>(
    () => egitmenIstegi(degerler, { limit, offset: 0, konumum }),
    [degerler, limit, konumum]
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useTutorSearch(params);

  const featuredParams = useMemo<FeaturedTutorParams>(() => {
    const { sort: _sort, exam: _exam, limit: _limit, offset: _offset, ...rest } =
      params;
    return rest;
  }, [params]);

  const featuredOnFirstPage = page === 1;
  const [featuredIds, setFeaturedIds] = useState<number[]>([]);
  const organicTutors = (data ?? []).filter(
    (t) => !(featuredOnFirstPage && featuredIds.includes(t.id))
  );

  const fiyatFiltreliMi =
    degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined;
  const yasFiltreliMi =
    degerler.minYas !== undefined || degerler.maxYas !== undefined;
  /* Filtre PENCERESİNDEKİ etkin grup sayısı (başlıktaki rozet); fiyat ve yaş
     aralığı birer grup. */
  const mobilFiltreSayisi =
    (fiyatFiltreliMi ? 1 : 0) +
    (gender ? 1 : 0) +
    (yasFiltreliMi ? 1 : 0) +
    (yakinimda ? 1 : 0) +
    (degerler.seviye !== undefined ? 1 : 0);

  const hasFilters = filtreliMi(EGITMEN_ARAMA, degerler);

  const seoTitle = subjects.length
    ? `${subjects.join(", ")} Öğretmenleri`
    : q.trim()
      ? `"${q.trim()}" için öğretmenler`
      : "Öğretmen Bul";
  const seoDesc = subjects.length
    ? `Türkiye'de ${subjects.join(", ")} dersi veren onaylı özel ders öğretmenlerini keşfet.`
    : "Türkiye'nin her yerindeki onaylı özel ders öğretmenlerini puan, fiyat ve branşa göre ara.";

  const clearAll = () => {
    useKonumStore.getState().unut();
    ayarla(bosDeger(EGITMEN_ARAMA));
  };

  const mobilHap = egitmenHapBasligi({
    q,
    dersler: subjects,
    konum: konumOzeti({
      yer,
      ilce: district,
      yakinimda: yakinimda,
      uzaktan: modeSegment === TeachingMode.ONLINE,
    }),
    sekil: modeSegment,
  });

  /* ── TELEFON: geri · hap · filtre, altında yatay filtre şeridi ──
     Anonim taraftaki (`PublicMarketplace`) ekranla AYNI görünüm; ortak bileşen
     `AramaMobilBaslik`. İkisi aynı ekrandır, iki kez yazılsaydı zamanla
     birbirine benzemez hâle gelirdi.

     Filtre modeli iki sayfada farklıdır ve bu yüzden çipleri her sayfa KENDİ
     durumundan üretir: burada ders şekli `modes` DİZİSİdir (`selectMode` tek
     değere indirger), anonim tarafta tek bir `sekil` değeridir. */
  /* Hap İKİ bilgiyi HER ZAMAN söyler (kullanıcı kararı, 16 Eyl 2026; Airbnb
     "Herhangi hafta • Misafir ekleyin" gibi): yer yoksa "Tüm Adana", ders
     şekli yoksa "Ders şekli ekleyin" daveti. Boş parça gizlenmez — kullanıcı
     neyi SEÇMEDİĞİNİ de görür ve hap onu tamamlamaya çağırır. */

  /* Şeritte DERS ŞEKLİ ve DERS ÇİPİ YOK (kullanıcı kararı, 16 Eyl 2026):
     ikisi de hapın iki satırında zaten yazıyor ("Matematik • Uzaktan");
     şeritte tekrarı gürültüydü. Değiştirmek için hap dokunulur. Sınav çipi
     kalıyor — hap onu taşımıyor. */
  const mobilCipler: FiltreCipi[] = [
    {
      id: "sirala",
      etiket: siralaEtiketi(degerler.sirala),
      aktif: Boolean(degerler.sirala),
      onClick: () => ayarla({ sirala: sonrakiSirala(degerler.sirala) }),
    },
    ...(degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined
      ? [{ id: "fiyat", etiket: fiyatEtiketi(degerler.minFiyat, degerler.maxFiyat), aktif: true, onClick: () => setShowFilters(true) }]
      : []),
    ...(degerler.seviye !== undefined
      ? [{ id: "seviye", etiket: seviyeEtiketi(degerler.seviye, seviyeMerdivenleri), aktif: true, onClick: () => setShowFilters(true) }]
      : []),
    ...(gender
      ? [{ id: "cinsiyet", etiket: `${cinsiyetEtiketi(gender)} ✕`, aktif: true, onClick: () => ayarla({ cinsiyet: "" }) }]
      : []),
    ...(degerler.yakinimda
      ? [{ id: "uzaklik", etiket: uzaklikCipi(degerler.yaricap), aktif: true, onClick: () => setShowFilters(true) }]
      : []),
    ...(exam
      ? [{ id: "exam", etiket: `${exam} ✕`, aktif: true, onClick: () => setExam("") }]
      : []),
  ];

  const mobilUst = mobil ? (
    <AramaMobilBaslik
      baslik={mobilHap.baslik}
      ozet={mobilHap.ozet}
      onHap={() => setMobilAramaAcik(true)}
      onGeri={geriDon}
      onFiltre={() => setShowFilters(true)}
      filtreSayisi={mobilFiltreSayisi}
      cipler={mobilCipler}
      filtreIkonu={<FilterIconSvg />}
    />
  ) : undefined;

  return (
    <DashboardShell
      basaDon
      title={seoTitle}
      navItems={navItems}
      mobilUst={mobilUst}
      mobilSade={mobil}
      sekmeler={null}
    >
      <Seo title={seoTitle} description={seoDesc} canonicalPath="/egitmenler" />
      <MobilAramaAkisi
        acik={mobilAramaAcik}
        onKapat={() => setMobilAramaAcik(false)}
      />

      <div className="mx-auto max-w-[1140px] space-y-6 pt-2">
        <div className="space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 md:text-[32px]">
            {seoTitle}
          </h1>
          <EgitmenFiltreCubugu
            degerler={degerler}
            ayarla={ayarla}
            seviyeMerdivenleri={seviyeMerdivenleri}
            filtreSayisi={mobilFiltreSayisi}
            hasActiveFilters={hasFilters}
            onClearAll={clearAll}
            onOpenModal={() => setShowFilters(true)}
          />
        </div>
        {/* ── Sonuçlar ── */}
        <div>
          {isLoading ? (
            <div className={KART_IZGARASI}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-52 animate-pulse rounded-2xl bg-slate-100 " />
              ))}
            </div>
          ) : isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-700 ring-1 ring-red-100 "
            >
              <span aria-hidden="true">⚠</span>
              <span className="flex-1">{getErrorMessage(error, "Öğretmenler yüklenemedi.")}</span>
              <button
                type="button"
                onClick={() => void refetch()}
                className="min-h-[44px] rounded-xl bg-white px-4 text-sm font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
              >
                Tekrar dene
              </button>
            </div>
          ) : organicTutors.length === 0 && featuredIds.length === 0 ? (
            <BosAramaKurtarma
              degerler={degerler}
              merdivenler={seviyeMerdivenleri}
              ayarla={ayarla}
              hasActiveFilters={hasFilters}
              onClearAll={clearAll}
            />
          ) : (
            <>
              <FeaturedTutorBlock
                params={featuredParams}
                enabled={featuredOnFirstPage}
                onIds={setFeaturedIds}
              />
              {organicTutors.length > 0 && (
                <div className="mb-3 flex items-center gap-2 text-xs text-slate-500 ">
                  <span>{organicTutors.length} öğretmen listeleniyor</span>
                  {isFetching && (
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-marka-mid" />
                      Güncelleniyor
                    </span>
                  )}
                </div>
              )}
              <div className={KART_IZGARASI}>
                {organicTutors.map((tutor) => (
                  <TutorCard key={tutor.id} tutor={tutor} />
                ))}
              </div>
              {(data?.length ?? 0) === limit && (
                <div className="mt-6 flex justify-center">
                  <Link
                    to={nextPageSearch(searchParams, page)}
                    className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-marka-soft-fg shadow-sm ring-1 ring-slate-200 transition hover:bg-marka-soft active:scale-95"
                  >
                    {isFetching ? "Yükleniyor…" : "Daha fazla göster"}
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Filtre Modalı ── */}
      <EgitmenFiltreModali
        acik={showFilters}
        kapat={() => setShowFilters(false)}
      />
    </DashboardShell>
  );
}
