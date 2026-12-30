import { KART_IZGARASI } from "@/components/kartIzgarasi";
import { type CSSProperties, useMemo, useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { limitForPage, nextPageSearch } from "@/lib/pagination";
import { DashboardShell } from "@/components/DashboardShell";
import { Seo } from "@/components/Seo";
import { AramaMobilBaslik, type FiltreCipi } from "@/components/AramaMobilBaslik";
import { FiltreAcilir } from "@/components/FiltreAcilir";
import { FiyatAraligi } from "@/components/FiyatAraligi";
import { MesafeSecici } from "@/components/MesafeSecici";
import { SeviyeSecici } from "@/components/SeviyeSecici";
import {
  BosAramaKurtarma,
  SiralaSecici,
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
import { CategoryBar, type CategoryKey } from "@/components/CategoryBar";
import { CompactSearch, DersArama, KutuphaneArama } from "@/components/HeroSearch";
import { MobilAramaAkisi } from "@/components/kesif/MobilAramaAkisi";
import { egitmenHapBasligi, uzaklikCipi } from "@/lib/aramaBasligi";
import { ilceListesindenYer, konumOzeti, yerinIlceleri, type YerSecimi } from "@/lib/yerArama";
import { useAramaDurumu } from "@/hooks/useAramaDurumu";
import { EgitmenFiltreModali } from "@/components/EgitmenFiltreModali";
import { useKonumStore } from "@/store/konumStore";
import { useYakinimdaKonum } from "@/hooks/useYakinimdaKonum";
import { bosDeger, filtreliMi } from "@/lib/urlSemasi";
import {
  EGITMEN_ARAMA,
  dersSorgusu,
  egitmenIstegi,
  kutuphaneAramaAdresi,
  type EgitmenAramasi,
} from "@/lib/aramaUrl";
import { type DersSekli } from "@/components/AramaSecicileri";
import { DENEMELER_ACIK, KUTUPHANELER_ACIK } from "@/lib/ozellikBayraklari";

const COK_KATEGORI = KUTUPHANELER_ACIK || DENEMELER_ACIK;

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
  /* Şeritteki açılır çipler: tek seferde tek pencere. */
  const [acikFiltre, setAcikFiltre] = useState<"fiyat" | "uzaklik" | "seviye" | "sirala" | null>(null);
  const kapatAcilir = useCallback(() => setAcikFiltre(null), []);
  // Filtre ÇUBUĞUNDAKİ "Seviye" çipiyle filtre penceresi ORTAK hook kullanır.
  const seviyeMerdivenleri = useSeviyeSecenekleri(subjects);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobilAramaAcik, setMobilAramaAcik] = useState(false);
  const mobil = useMobil();
  const navigate = useNavigate();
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
  const hasModalFilters =
    fiyatFiltreliMi ||
    !!gender ||
    yasFiltreliMi ||
    yakinimda ||
    degerler.seviye !== undefined;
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

  // Geniş aramada arama butonuna basınca (q/district zaten canlı state'i
  // sürdüğü için) yalnızca geniş paneli kapat.
  /* Taslak: geniş hap her AÇILIŞTA adresten yeniden çözülür — kullanıcı
     hapı kapatıp çipten filtre değiştirse bile bir sonraki açılış güncel. */
  const taslagiCoz = () => ({
    ders: subjects[0] ?? "",
    dersEtiket: subjects[0] ?? q,
    sekil: (modes[0] ?? "") as DersSekli,
    yer: ilceListesindenYer(yer, district),
    yakinimda: yakinimda,
  });
  const [taslak, setTaslak] = useState(taslagiCoz);
  /* Geniş aramadaki sekme (16 Eyl 2026): "Kütüphaneler"e basmak sayfayı
     değiştirmez, formu kütüphane hapına çevirir; Ara → /kutuphaneler. Eğitmen
     taslağı bu arada durur, sekme geri gelince aynen görünür. */
  const [aramaKategori, setAramaKategori] = useState<CategoryKey>("egitmenler");
  const [kTaslak, setKTaslak] = useState<{ yer: YerSecimi | null; yakinimda: boolean }>({
    yer: null,
    yakinimda: false,
  });
  const [oncekiAcik, setOncekiAcik] = useState(false);
  if (searchOpen !== oncekiAcik) {
    setOncekiAcik(searchOpen);
    if (searchOpen) {
      setTaslak(taslagiCoz());
      setAramaKategori("egitmenler");
    }
  }
  const submitKutuphane = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(
      kutuphaneAramaAdresi({
        konum: {
          yer: kTaslak.yer?.tur === "mahalle" ? kTaslak.yer : null,
          ilce: yerinIlceleri(kTaslak.yer),
        },
        yakinimda: kTaslak.yakinimda,
      })
    );
    setSearchOpen(false);
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    ayarla({
      ...dersSorgusu(taslak.ders, taslak.dersEtiket),
      sekil: taslak.sekil ? [taslak.sekil] : [],
      konum: {
        yer: taslak.yer?.tur === "mahalle" ? taslak.yer : null,
        ilce: yerinIlceleri(taslak.yer),
      },
      yakinimda: taslak.yakinimda,
    });
    setSearchOpen(false);
  };

  /* ── Navbar ortası ──
     Kapalı: kompakt arama pill'i (tıklayınca geniş hali açar).
     Açık:  ana sayfadaki kategori çubuğu (sekmeler başka sayfaya götürür). */
  /* Hapın iki satırı (telefonda başlık, masaüstünde daralmış hap) `lib/aramaBasligi`den: konum seçiliyse başlık konumu
     söyler ("Çukurova bölgesindeki eğitmenler"), alt satır ders + şekil. */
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

  const navCenter = (
    <div key={searchOpen ? "cats" : "compact"} className="w-full animate-in fade-in duration-300">
      {searchOpen ? (
        COK_KATEGORI ? (
          <CategoryBar active={aramaKategori} onSec={setAramaKategori} />
        ) : (
          <div className="flex items-center justify-center gap-2 py-1 text-sm font-semibold text-slate-700">
            <span>Öğretmen ara</span>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Aramayı kapat"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )
      ) : (
        <div className="flex w-full justify-center">
          <CompactSearch
            active="egitmenler"
            placeholder="Ders veya öğretmen ara"
            parcalar={mobilHap.parcalar}
            onOpen={() => setSearchOpen(true)}
          />
        </div>
      )}
    </div>
  );

  /* ── Navbar altı ──
     Açık: ana sayfadaki büyük arama hapı. Kapalı: filtre çubuğu. */
  /* GENİŞ ARAMA = ANA SAYFADAKİ HAP, ADRESTEN DOLU (kullanıcı kararı,
     16 Eyl 2026: "tekrar çubuğa tıklayınca aramayı yaparkenki bilgiler
     orada girili olmalı"). Eskiden burada ayrı bir `BigSearch` vardı (yer +
     ders); ders şeklini ve Yakınımda'yı bilmiyor, seçilmiş dersi de
     göstermiyordu. Taslak hap açıldığında adresten çözülür; Ara adrese
     yazar. Telefonun adımlı yüzeyi (`MobilAramaAkisi`) aynı şeyi yapıyor. */
  const bigSearchRow = (
    <div className="flex justify-center px-4 pb-3 pt-1 sm:px-6">
      {aramaKategori === "kutuphaneler" ? (
        <KutuphaneArama
          yer={kTaslak.yer}
          /* Fonksiyonel güncelleme ŞART: hap yer seçince art arda setYer ve
             setYakinimda(false) çağırır; ikincisi eski kapanıştaki `yer`i
             (null) geri yazıyordu, Merkez seçimi kayboluyordu (ölçüldü). */
          setYer={(v) =>
            setKTaslak((o) => ({ yer: v, yakinimda: v ? false : o.yakinimda }))
          }
          yakinimda={kTaslak.yakinimda}
          setYakinimda={(v) =>
            setKTaslak((o) => ({ yer: v ? null : o.yer, yakinimda: v }))
          }
          onSubmit={submitKutuphane}
        />
      ) : (
      <DersArama
        ders={taslak.ders}
        dersEtiket={taslak.dersEtiket}
        onDersChange={(qDeger, etiket) =>
          setTaslak((o) => ({ ...o, ders: qDeger, dersEtiket: etiket }))
        }
        sekil={taslak.sekil}
        setSekil={(v) => setTaslak((o) => ({ ...o, sekil: v }))}
        yer={taslak.yer}
        setYer={(v) => setTaslak((o) => ({ ...o, yer: v }))}
        yakinimda={taslak.yakinimda}
        setYakinimda={(v) => setTaslak((o) => ({ ...o, yakinimda: v }))}
        onSubmit={submitSearch}
      />
      )}
    </div>
  );

  const filterBar = (
    <div className="flex justify-center w-full">
      <div
        className="flex items-center justify-center gap-2 overflow-x-auto px-6 pb-2.5 pt-3"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" } as CSSProperties}
      >
      {/* Filtreler butonu */}
      <button
        onClick={() => setShowFilters(true)}
        className={`relative flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm transition hover:shadow ${
          hasModalFilters
            ? "border-slate-900 bg-white text-slate-900 "
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 "
        }`}
      >
        <FilterIconSvg />
        Filtreler
        {/* Etkin filtre SAYISI, telefon başlığındaki rozetle aynı dil
            (koyu, küçük). Turuncu onay işareti marka aksanını aksiyon dışı
            bir yerde kullanıyordu. */}
        {hasModalFilters && (
          <span
            aria-hidden
            className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-slate-900 px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-white"
          >
            {mobilFiltreSayisi}
          </span>
        )}
      </button>

      <div className="h-5 w-px shrink-0 bg-slate-200 " />

      {/* Sıralama açılır çipi (NN/g: fiyat ve puana göre karşılaştırma) */}
      <FiltreAcilir
        etiket={siralaEtiketi(degerler.sirala)}
        aktif={Boolean(degerler.sirala)}
        acik={acikFiltre === "sirala"}
        onAc={() => setAcikFiltre("sirala")}
        onKapat={kapatAcilir}
        onTemizle={() => ayarla({ sirala: "" })}
        genislik="w-[280px]"
      >
        <SiralaSecici
          secili={degerler.sirala}
          onSec={(v) => {
            ayarla({ sirala: v });
            kapatAcilir();
          }}
        />
      </FiltreAcilir>

      {/* AÇILIR ÇİPLER — Airbnb "Fiyat ⌄ / Yerin türü ⌄" */}
      <FiltreAcilir
        etiket={fiyatEtiketi(degerler.minFiyat, degerler.maxFiyat)}
        aktif={degerler.minFiyat !== undefined || degerler.maxFiyat !== undefined}
        acik={acikFiltre === "fiyat"}
        onAc={() => setAcikFiltre("fiyat")}
        onKapat={kapatAcilir}
        onTemizle={() => ayarla({ minFiyat: undefined, maxFiyat: undefined })}
      >
        <FiyatAraligi acik={acikFiltre === "fiyat"} />
      </FiltreAcilir>
      {seviyeMerdivenleri.length > 0 && (
        <FiltreAcilir
          etiket={seviyeEtiketi(degerler.seviye, seviyeMerdivenleri)}
          aktif={degerler.seviye !== undefined}
          acik={acikFiltre === "seviye"}
          onAc={() => setAcikFiltre("seviye")}
          onKapat={kapatAcilir}
          onTemizle={() => ayarla({ seviye: undefined })}
        >
          <SeviyeSecici
            merdivenler={seviyeMerdivenleri}
            secili={degerler.seviye}
            sec={(id) => ayarla({ seviye: id })}
          />
        </FiltreAcilir>
      )}
      {degerler.yakinimda && (
        <FiltreAcilir
          etiket={uzaklikCipi(degerler.yaricap)}
          aktif
          acik={acikFiltre === "uzaklik"}
          onAc={() => setAcikFiltre("uzaklik")}
          onKapat={kapatAcilir}
          onTemizle={() => ayarla({ yakinimda: false, yaricap: undefined })}
          genislik="w-[460px]"
        >
          <MesafeSecici
            yaricap={degerler.yaricap}
            sec={(km) => ayarla({ yakinimda: true, yaricap: km })}
            kaldir={() => ayarla({ yakinimda: false, yaricap: undefined })}
          />
        </FiltreAcilir>
      )}

      {/* Seçili cinsiyet chip'i */}
      {gender && (
        <button
          type="button"
          onClick={() => ayarla({ cinsiyet: "" })}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-900 transition hover:bg-slate-50"
        >
          {cinsiyetEtiketi(gender)}
          <span aria-hidden className="ml-0.5 text-xs text-slate-500">✕</span>
          <span className="sr-only">filtresini kaldır</span>
        </button>
      )}

      {/* Aktif sınav chip'i */}
      {exam && (
        <button
          type="button"
          onClick={() => setExam("")}
          className="shrink-0 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-sm font-medium text-amber-700 transition hover:bg-amber-100 "
        >
          {exam}
          <span aria-hidden className="ml-0.5 text-xs">✕</span>
        </button>
      )}

      {/* Tek tık temizleme — en az bir filtre etkinken */}
      {hasFilters && (
        <button
          type="button"
          onClick={clearAll}
          className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-500 underline-offset-2 transition hover:text-slate-900 hover:underline"
        >
          Temizle
        </button>
      )}

      {/* DERS ÇİPİ ve DERS ŞEKLİ ŞERİTTE YOK (kullanıcı kararı, 16 Eyl 2026):
          ikisi de üstteki hapta yazıyor ("Çukurova bölgesindeki öğretmenler /
          Matematik • Yüz yüze"); şeritte tekrar gürültüydü. Değiştirmek için
          hap açılır. Sınav çipi kalıyor — hap onu taşımıyor. */}
      </div>
    </div>
  );

  const navBottom = searchOpen ? bigSearchRow : filterBar;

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
      navGri
      basaDon
      title={seoTitle}
      navItems={navItems}
      center={mobil ? undefined : navCenter}
      bottom={mobil ? undefined : navBottom}
      mobilUst={mobilUst}
      mobilSade={mobil}
      sekmeler={null}
    >
      <Seo title={seoTitle} description={seoDesc} canonicalPath="/egitmenler" />
      {/* Geniş arama açıkken sayfayı hafifçe karart; tıklayınca kapat. */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/10 animate-in fade-in duration-200"
          onClick={() => setSearchOpen(false)}
        />
      )}
      <MobilAramaAkisi
        acik={mobilAramaAcik}
        onKapat={() => setMobilAramaAcik(false)}
      />

      <div className="mx-auto max-w-[1050px] space-y-4 pt-4">
        <h1 className="sr-only">{seoTitle}</h1>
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
