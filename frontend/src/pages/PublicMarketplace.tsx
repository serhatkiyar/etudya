import { KART_IZGARASI } from "@/components/kartIzgarasi";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  limitForPage,
  nextPageSearch,
} from "@/lib/pagination";
import { PublicShell } from "@/components/PublicShell";
import { Seo } from "@/components/Seo";
import { TutorCard } from "@/components/TutorCard";
import { FeaturedTutorBlock } from "@/components/FeaturedTutorBlock";
import { useTutorSearch } from "@/hooks/useTutorSearch";
import { useGeriDonus } from "@/hooks/useGeriDonus";
import { getErrorMessage } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";
import { TeachingMode } from "@/types";
import type { FeaturedTutorParams, TutorSearchParams } from "@/api/tutors";
import { MobilAramaAkisi } from "@/components/kesif/MobilAramaAkisi";
import { type DersSekli } from "@/components/AramaSecicileri";
import { useAramaDurumu } from "@/hooks/useAramaDurumu";
import { EGITMEN_ARAMA, egitmenIstegi } from "@/lib/aramaUrl";
import { bosDeger, filtreliMi } from "@/lib/urlSemasi";
import { EgitmenFiltreModali } from "@/components/EgitmenFiltreModali";
import { EgitmenFiltreCubugu } from "@/components/EgitmenFiltreCubugu";
import { useKonumStore } from "@/store/konumStore";
import { useYakinimdaKonum } from "@/hooks/useYakinimdaKonum";
import { useMobil } from "@/hooks/useMedyaSorgusu";
import { AramaMobilBaslik, type FiltreCipi } from "@/components/AramaMobilBaslik";
import {
  BosAramaKurtarma,
  cinsiyetEtiketi,
  fiyatEtiketi,
  seviyeEtiketi,
  siralaEtiketi,
  sonrakiSirala,
} from "@/components/EgitmenAramaParcalari";
import { useSeviyeSecenekleri } from "@/hooks/useSubjects";
import { egitmenHapBasligi, uzaklikCipi } from "@/lib/aramaBasligi";
import { konumOzeti } from "@/lib/yerArama";

/* ─── options ─────────────────────────────────────────── */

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

/** Sayfa başına eğitmen sayısı. */
const PER_PAGE = 20;

export default function PublicMarketplace() {
  /*
   * URL ↔ state `useAramaDurumu` üzerinden (Paket 2).
   *
   * Buradaki elle senkron bloğu `Libraries` ile AYNI bug'ı taşıyordu: yazma
   * efekti URL'i `new URLSearchParams()` ile sıfırdan kuruyor, dolayısıyla
   * aynı dosyanın okuduğu `?sayfa=` parametresini siliyordu.
   * `/egitmenler?sayfa=3` bağlantısı karşı tarafta ilk 20 sonuca dönüyordu.
   * Tek kök, iki yüzey → tek düzeltme.
   */
  const { degerler, ayarla, params: searchParams } = useAramaDurumu(EGITMEN_ARAMA);
  const { konum, ders: subjects, sinav: exam, sayfa: page } = degerler;
  // Anonim yüzey ders şeklini TEK değer gibi kullanıyor (UI'da değiştirilmiyor,
  // yalnız ana sayfadan gelen filtre korunuyor); şema çoklu tuttuğu için ilki
  // alınır.
  const sekil = (degerler.sekil[0] ?? "") as DersSekli;
  const district = konum.ilce;
  const yer = konum.yer;
  const limit = limitForPage(page, PER_PAGE);

  const setExam = (v: string) => ayarla({ sinav: v });

  // Sıralama ADRESTE (9 Eyl 2026). Yerel state'teyken paylaşılamıyor,
  // yenilemede sıfırlanıyor ve geri tuşu onu geri almıyordu — incelenen yedi
  const [showFilters, setShowFilters] = useState(false);
  // Filtre ÇUBUĞUNDAKİ "Seviye" çipiyle filtre penceresi ORTAK hook kullanır.
  const seviyeMerdivenleri = useSeviyeSecenekleri(subjects);
  // Koordinat adrese YAZILMAZ; yalnız istekte kullanılır.
  const konumum = useKonumStore((s) => s.konum);
  /* Adresteki "yakınımda" niyeti koordinat ister; izin yoksa bayrak düşer. */
  useYakinimdaKonum(degerler.yakinimda, () =>
    ayarla({ yakinimda: false, yaricap: undefined }, { replace: true })
  );
  const [mobilAramaAcik, setMobilAramaAcik] = useState(false);
  const mobil = useMobil();
  const geriDon = useGeriDonus(ROUTES.home);
  const q = degerler.q;

  const params = useMemo<TutorSearchParams>(
    () => egitmenIstegi(degerler, { limit, offset: 0, konumum }),
    [degerler, limit, konumum]
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useTutorSearch(params);

  // ── Öne çıkarma bloğu ──
  // Arama ile AYNI filtreler; `sort`/`exam` GEÇMEZ (blokta sıralama satın
  // alınmaz). Yalnız ilk sayfada çizilir: 2. sayfada reklam beklenmez ve
  // aynı kartın iki sayfada birden çıkması kafa karıştırır.
  const featuredParams = useMemo<FeaturedTutorParams>(() => {
    // Aramanın isteğinden ÇIKARARAK türetilir: elle ikinci kez kurulunca
    // (bugüne kadar öyleydi) blok ile liste sessizce ayrışıyordu.
    const {
      sort: _sort,
      exam: _exam,
      limit: _limit,
      offset: _offset,
      ...rest
    } = params;
    return rest;
  }, [params]);

  const featuredOnFirstPage = page === 1;
  const [featuredIds, setFeaturedIds] = useState<number[]>([]);
  // Blokta gösterilen eğitmen organik listede TEKRAR çizilmez.
  const organicTutors = (data ?? []).filter(
    (t) => !(featuredOnFirstPage && featuredIds.includes(t.id))
  );

  // Şemadan türer: yeni bir filtre eklendiğinde bu satırı güncellemeyi
  // unutmak, rozeti sessizce yanlış gösterirdi. Eskiden yalnız `sort`a
  // bakıyordu ve anonim yüzeyde başka filtre de yoktu.
  const hasActiveFilters = filtreliMi(EGITMEN_ARAMA, degerler);
  /* Filtre PENCERESİNDEKİ etkin grup sayısı (rozet). Hapta zaten görünen
     ders/yer/şekil sayılmaz; fiyat ve yaş aralığı birer grup. */
  const mobilFiltreSayisi =
    (degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined ? 1 : 0) +
    (degerler.cinsiyet ? 1 : 0) +
    (degerler.minYas !== undefined || degerler.maxYas !== undefined ? 1 : 0) +
    (degerler.yakinimda ? 1 : 0) +
    (degerler.seviye !== undefined ? 1 : 0);

  const clearAll = () => {
    useKonumStore.getState().unut();
    ayarla(bosDeger(EGITMEN_ARAMA));
  };

  const seoTitle = subjects.length
    ? `${subjects.join(", ")} Öğretmenleri`
    : q.trim()
      ? `"${q.trim()}" için öğretmenler`
      : "Öğretmen Ara";
  const seoDesc = subjects.length
    ? `Türkiye'de ${subjects.join(", ")} dersi veren onaylı özel ders öğretmenlerini keşfet.`
    : "Türkiye'nin her yerindeki onaylı özel ders öğretmenlerini puan, fiyat ve branşa göre ara.";

  const mobilHap = egitmenHapBasligi({
    q,
    dersler: subjects,
    konum: konumOzeti({
      yer,
      ilce: district,
      yakinimda: degerler.yakinimda,
      uzaktan: sekil === TeachingMode.ONLINE,
    }),
    sekil: sekil,
  });

  /* ── TELEFON: geri · hap · filtre, altında yatay filtre şeridi ──
     Kullanıcı kararı (9 Eyl 2026), referans Airbnb arama ekranı. Burada
     eskiden ana sayfanın kabuğu vardı: logo, "Ders Ver", "Giriş Yap",
     kategori şeridi ve ayrı bir "Filtreler" düğmesi. Sonuç ekranında gereken
     üç şey var — nereden geldiğin, ne aradığın, nasıl daraltacağın.

     Görünüm `Marketplace` (oturumlu) ile ORTAK bileşenden gelir; durum
     değil — iki sayfanın filtre modeli farklıdır. */
  /* Hap İKİ bilgiyi HER ZAMAN söyler (kullanıcı kararı, 16 Eyl 2026; Airbnb
     "Herhangi hafta • Misafir ekleyin" gibi): yer yoksa "Tüm Adana", ders
     şekli yoksa "Ders şekli ekleyin" daveti. Boş parça gizlenmez — kullanıcı
     neyi SEÇMEDİĞİNİ de görür ve hap onu tamamlamaya çağırır. */

  /* Çipler UYDURMA DEĞİL: hepsi zaten adreste yaşayan ve arama isteğine giden
     filtrelerdir. Ders şekli TEK seçimdir — aynı çipe tekrar dokunmak filtreyi
     kaldırır; iki çip birden seçili görünseydi kullanıcıya olmayan bir
     kombinasyon vaat edilirdi. */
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
    ...(degerler.cinsiyet
      ? [{ id: "cinsiyet", etiket: `${cinsiyetEtiketi(degerler.cinsiyet)} ✕`, aktif: true, onClick: () => ayarla({ cinsiyet: "" }) }]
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
    <PublicShell
      basaDon
      mobilUst={mobilUst}
      mobilSade={mobil}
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
            hasActiveFilters={hasActiveFilters}
            onClearAll={clearAll}
            onOpenModal={() => setShowFilters(true)}
          />
        </div>
        {/*
          * KAYIT BANDI SÖKÜLDÜ (kullanıcı kararı, 9 Eyl 2026 · ÜK-10).
          *
          * Buradaki koşulsuz turuncu bant, ziyaretçi tek bir eğitmen bile
          * görmeden hesap istiyordu — NN/g'nin "Login Walls" başlığında
          * ölçtüğü kusur. Üstelik yanlış vaat veriyordu: "mesaj için hesap aç"
          * diyordu ama mesajlaşma giriş + telefon doğrulaması ister; ders
          * öncesi yazışma da sınırlıdır (Modül 5), yani hesap açmak tek
          * başına mesajlaşmayı AÇMIYOR.
          *
          * Kapı artık eylemde: kalbe ya da "Ders Talep Et"e basıldığında
          * pencere açılıyor ve sayfa kaybolmuyor. Yerine hiçbir şey KONMADI —
          * navbar'daki "Giriş Yap" zaten duruyor. Nöbetçi:
          * `__guards__/anonimBantSokumu`.
          */}

        {/* Sonuçlar */}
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
              {/* Hata bir çıkmaz sokak olmasın: sayfa yenilemeden yeniden dene. */}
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
              hasActiveFilters={hasActiveFilters}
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
              {/* Anonim de kalbi görür — tıklayınca giriş modalı, giriş sonrası niyet uygulanır */}
              <div className={KART_IZGARASI}>
                {organicTutors.map((tutor) => (
                  <TutorCard key={tutor.id} tutor={tutor} />
                ))}
              </div>
              {(data?.length ?? 0) === limit && (
                <div className="mt-6 flex justify-center">
                  {/* Gerçek bağlantı: crawler takip edebilsin ve kullanıcı
                      yeni sekmede açabilsin. Tıklama SPA içinde kalır. */}
                  <Link
                    to={nextPageSearch(searchParams, page)}
                    className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-marka-soft-fg shadow-sm ring-1 ring-slate-200 transition hover:bg-marka-soft active:scale-95 disabled:opacity-60 "
                  >
                    {isFetching ? "Yükleniyor…" : "Daha fazla göster"}
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/*
        * Boş "Filtrele ve Sırala" penceresi SÖKÜLDÜ (ÜK-10). Gövdesinde tek
        * bir filtre yoktu, yalnız "ücretsiz hesap oluşturun" reklam kartı
        * duruyordu: işlevsel görünen bir düğme pazarlama gösteriyordu.
        *
        * Yerine oturumlu yüzeyle AYNI pencere geliyor. Teknik engel yoktu —
        * `/tutors/price-histogram` ve `/tutors/gender-facets` uçları anonime
        * açık, yani sunucu bu sayıları zaten bedavaya veriyordu.
        */}
      <EgitmenFiltreModali
        acik={showFilters}
        kapat={() => setShowFilters(false)}
      />
    </PublicShell>
  );
}
