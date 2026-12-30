import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useMutation } from "@tanstack/react-query";
import { DashboardHeader } from "@/components/DashboardHeader";
import { PanelSekmeleri } from "@/components/PanelSekmeleri";
import { MobilAltSekmeler } from "@/components/MobilAltSekmeler";
import { SiteFooter } from "@/components/SiteFooter";
import { useAuthStore } from "@/store/authStore";
import { resendEmailVerification } from "@/api/auth";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import { navForRole, panoSekmeleriForRole, type NavItem } from "@/lib/nav";

const VERIFY_BANNER_DISMISSED_KEY = "etudya_verify_banner_dismissed";

interface DashboardShellProps {
  title: string;
  navItems?: NavItem[];
  children?: ReactNode;
  /**
   * Kenardan-kenara (tam-viewport) yerleşim. true iken sayfa kaydırması kapanır,
   * içerik üst bar altındaki tüm alanı padding'siz doldurur (ör. mesajlaşma).
   */
  flush?: boolean;
  /** Navbar ortasına yerleşen içerik (ör. arama pill'i). */
  center?: ReactNode;
  /** Navbar'ın alt satırına yerleşen içerik (ör. filtre çubuğu). */
  bottom?: ReactNode;
  /**
   * PANEL ŞERİDİ (üst barın altındaki kalıcı sekme satırı).
   *
   * `undefined` (varsayılan): kabuk şeridi role göre KENDİSİ türetir. Böylece
   * ~40 panel sayfasının hiçbirine dokunmadan şerit her yerde görünür — aksi
   * hâlde aynı prop kırk yerde tek tek geçilir ve bir tanesi mutlaka unutulur.
   *
   * `null`: şerit kapatılır. Mağaza yüzeyleri bunu geçer — eğitmen orada
   * ALICI rolündedir ve mağazanın kendi gezinmesi (`StoreLayout`) vardır.
   */
  sekmeler?: NavItem[] | null;
  /**
   * İÇERİK GENİŞLİĞİ — adlandırılmış sınıf (kullanıcı kararı, 8 Eyl 2026).
   *
   * Ölçüm: panel şeridinin altı sekmesinde BEŞ farklı genişlik vardı
   * (768 · 1536 · 672 · 768 · 1024 · 672) ve hiçbiri bir kurala bağlı değildi.
   * Kullanıcı: *"ilanım, ders rezervasyonları falan gibi yerlerde sayfa
   * genişliğinde bir standart yok gibi görünüyor."*
   *
   * Kusur farklı genişlik DEĞİL — taranan altı tasarım sisteminin hiçbiri tek
   * sabit genişlik dayatmıyor (Atlassian 3 grid: 1296/864/fluid, GitLab
   * 990/1280/full, Wix "layout intents", Polaris `narrowWidth`/`fullWidth`).
   * Kusur, farkın KURALSIZ olmasıydı: 672 ile 768 arasındaki seçim tesadüftü.
   *
   *  • `dar`  (768) — form ve uzun metin. Satır uzunluğunu 50–75 karakterde
   *    tutar (Baymard 50–60, GOV.UK ≤75, WCAG 1.4.8 ≤80). İlanım, Öne çıkar.
   *  • `orta` (1152) — pano, liste, detay, ayarlar. Atlassian "fixed-wide",
   *    GitLab 1280 sınıfının karşılığı.
   *  • Tam genişlik ayrı bir eksen: `flush` (mesajlaşma).
   *
   * Geçilmezse kabuk sarmalayıcı KOYMAZ — kırk panel sayfasının mevcut
   * yerleşimi bozulmasın diye. Şeridin sayfaları açıkça geçmek ZORUNDA;
   * nöbetçisi `__guards__/panelGenisligi.test.ts`.
   */
  genislik?: PanelGenisligi;
  /** Telefonda (yalnız `<md`) en üstte duran içerik — bkz. `PublicNavbar`. */
  mobilUst?: ReactNode;
  /**
   * Telefonda logo ve hesap ikonlarını üst bardan kaldırır. Yalnız kendi
   * gezinmesini taşıyan (geri düğmesi + alt sekme çubuğu) yüzeyler açar.
   */
  mobilSade?: boolean;
  /**
   * MOBİL DETAY EKRANI — `PublicShell`deki aynı adlı propla AYNI sözleşme.
   * `<md` bandında üst barı ve alt sekme çubuğunu çizmez, `main` padding'ini
   * sıfırlar. Rotanın iki kabuğu (anonim/girişli) ayrışmasın diye ikisinde de
   * var: eğitmen profili girişte `DashboardShell`e düşüyor.
   */
  mobilDetayEkrani?: boolean;
  /**
   * Telefonda YALNIZ üst barı gizle; alt sekme çubuğu ve altbilgi kalır.
   *
   * `mobilDetayEkrani`den farkı bu: orada ekranı tek bir ilan doldurur ve alt
   * çubuk da kalkar. Burada sayfa hâlâ bir listedir, yalnız KENDİ başlığını
   * çiziyordur — kütüphane sonuç ekranı böyle (kullanıcı kararı, 11 Eyl
   * 2026): eğitmen sonuç ekranındaki gibi geri · hap · filtre başlığı ve
   * hemen altında filtre şeridi. Kabuğun hapı + kategori şeridi orada ikinci
   * bir başlık olurdu.
   *
   * Üst bar gizlenince `--yapiskan-ust` kendiliğinden 0 olur (yükseklik
   * ölçülen düğümden gelir), yani sayfanın kendi yapışkan başlığı `top: 0`a
   * oturur.
   */
  mobilUstGizle?: boolean;
  /**
   * Sayfanın altındaki `SiteFooter`ı çizme. `PublicShell`deki eşiyle AYNI
   * sözleşme. ALTBİLGİ VARSAYILAN OLARAK VAR (kullanıcı, 16 Eyl 2026: "hesap
   * giriliyken footer koyulmuyor mu?"): girişli kabuk altbilgiyi hiç
   * çizmiyordu, aynı sayfa anonimken altbilgili girişliyken altbilgisizdi.
   * `flush` (mesajlaşma) ekranı zaten tam boy, orada çizilmez.
   */
  altBilgiGizli?: boolean;
  /**
   * Üst barın ALT SATIRI (arama hapı) açık mı?
   *
   * `true` (varsayılan) bugünkü davranıştır: satır her zaman açık. Ana sayfa
   * bunu scroll'a bağlı olarak kapatıyor (kaydırınca hap kompakta iner) ama o
   * mantık bugün `Landing`in KENDİ navbar kopyasında yaşıyor. Prop, o
   * davranışın ortak kabuğa taşınabilmesi için var; geçilmediğinde hiçbir
   * yüzeyde bir şey değişmez.
   */
  expanded?: boolean;
  /**
   * KEŞİF YÜZEYİ RİTMİ — vitrin şeritleri üst bara YAKIN başlar.
   *
   * `true` iken `main` yatay padding'ini korur ama üstte yalnız 8px bırakır;
   * dikey ritmi şeritlerin kendisi taşır. Ölçülmüş kusur (10 Eyl 2026,
   * kullanıcı: *"kütüphaneler vitrini daha yukarı"*): üst barın altındaki
   * boşluk `/`de 40px (telefon) / 56px (masaüstü), `/kutuphaneler`de 24px'ti
   * — aynı dilin iki yüzeyi iki farklı ritim kullanıyordu. Referans
   * (Airbnb, 390px) ~27px.
   *
   * Sayı TEK yerde: iki yüzey de bu bayrağı geçtiği için ayrışamazlar.
   */
  icerikSiki?: boolean;
  /** Gri üst bar — yalnız keşfet/arama ekranları (bkz. `DashboardHeader`). */
  navGri?: boolean;
  /** Footer'da "Başa dön" — yalnız uzun arama ekranları (bkz. `SiteFooter`). */
  basaDon?: boolean;
}

export type PanelGenisligi = "dar" | "orta" | "genis";

/**
 * Adlandırılmış genişlik sınıfları — tek kaynak.
 *
 * `genis` 17 Eyl 2026'da eklendi: Preply'ın eğitmen ekranları (takvim, pano)
 * geniş ekranda 1152px'e sıkışmıyor, kenar boşluğu dışında ekranı kullanıyor.
 * Okuma kolonu olan sayfalar (`dar`) ve kart listeleri (`orta`) değişmedi.
 */
export const PANEL_GENISLIKLERI: Record<PanelGenisligi, string> = {
  dar: "mx-auto w-full max-w-3xl",
  orta: "mx-auto w-full max-w-6xl",
  genis: "mx-auto w-full max-w-[1600px]",
};

/**
 * İlk karede `--yapiskan-ust` sıçramasını önlemek için üst yığının gerçek
 * Tailwind ölçülerine dayalı başlangıç tahmini. `useLayoutEffect` ve
 * `ResizeObserver` gerçek piksel ölçümüyle bunu anında kesinleştirir.
 */
function tahminiYapiskanUst({
  panelSekmeleriVar,
  mobilGizli,
  mobilBosUst,
  dogrulamaBandiVar,
}: {
  panelSekmeleriVar: boolean;
  mobilGizli: boolean;
  mobilBosUst: boolean;
  dogrulamaBandiVar: boolean;
}): number {
  const genislik = typeof window !== "undefined" ? window.innerWidth : 1280;
  if (mobilGizli && genislik < 768) return 0;

  let yukseklik: number;
  if (panelSekmeleriVar) {
    // Panel üst barı `<md` bandında `h-0`, sekme şeridi `hidden md:block`.
    // `≥md`: üst bar (`md:h-[72px]` + 1px çizgi = 73px) + şerit (`py-4 leading-6` + 1px = 57px).
    yukseklik = genislik < 768 ? 0 : 73 + 57;
  } else if (mobilBosUst && genislik < 768) {
    yukseklik = 0;
  } else {
    // Şeffaf/keşif üst barı: `pt-5 pb-2` (28px) + satır (~40px) + 1px çizgi.
    yukseklik = 69;
  }

  if (dogrulamaBandiVar) {
    yukseklik += 53;
  }
  return yukseklik;
}

export function DashboardShell({
  title,
  navItems,
  children,
  flush = false,
  center,
  bottom,
  mobilUst,
  mobilSade = false,
  sekmeler,
  genislik,
  mobilDetayEkrani = false,
  mobilUstGizle = false,
  altBilgiGizli = false,
  expanded = true,
  icerikSiki = false,
  navGri = false,
  basaDon = false,
}: DashboardShellProps) {
  const user = useAuthStore((s) => s.user);
  const panelSekmeleri =
    sekmeler === undefined ? panoSekmeleriForRole(user?.role_id) : sekmeler;
  /*
   * `navItems` geçilmediğinde ROLDEN türetilir.
   *
   * Eskiden geçilmeyen yerde menü boş kalıyordu ve bu sessizdi: sayfa açılır,
   * hiçbir test kırılmaz, yalnız üst bardaki favori kısayolu ve açılır
   * menüdeki rol satırları o ekranda YOK olur. Yeni yazılan üç eğitmen
   * yüzeyinde (Değerlendirmeler, İlan Ayarları, Öne çıkar) tam da bu oldu —
   * kusur gerçek tarayıcı turunda görüldü. Şerit zaten rolden türüyordu;
   * iki türevin ayrı kurallarla çalışması kusurun kendisiydi.
   *
   * Açıkça geçilen değer her zaman kazanır (ör. `TutorProfile` oturum
   * sahibinin rolüne göre geçer, `Demands` ekranına göre).
   */
  const menuOgeleri = navItems ?? navForRole(user?.role_id);

  const [verifyDismissed, setVerifyDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(VERIFY_BANNER_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [verifyCooldown, setVerifyCooldown] = useState(0);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setVerifyCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [verifyCooldown]);

  const handleDismissVerifyBanner = () => {
    setVerifyDismissed(true);
    try {
      sessionStorage.setItem(VERIFY_BANNER_DISMISSED_KEY, "1");
    } catch {
      /* sessionStorage erişilemezse yalnız bellek içi kapat */
    }
  };

  const resendVerify = useMutation({
    mutationFn: resendEmailVerification,
    onSuccess: (res) => {
      setVerifyCooldown(60);
      toast.success(res.detail ?? "Doğrulama bağlantısı e-postana gönderildi.");
    },
    onError: (err) =>
      toast.error(getErrorMessage(err, "Doğrulama e-postası gönderilemedi.")),
  });
  const showVerifyBanner =
    !!user && user.email_verified === false && !verifyDismissed;

  // Sekme başlığı yalnız sayfa adı (kullanıcı kararı, 22 Eyl 2026: "başında
  // Etudya yazmasın") — önceki "Etudya · X" öneki kaldırıldı.
  useEffect(() => {
    document.title = title;
  }, [title]);

  /* ── YAPIŞKAN ÜST BOŞLUK — tek kaynak (kullanıcı kararı, 7 Eyl 2026) ──
   *
   * Kusur: başlık zaten yapışkandı ama doğrulama şeridi AKIŞTAYDI. Sayfa
   * kaydırılınca şerit gidiyor, yanındaki yapışkan kart da 60 piksel peşinden
   * sürükleniyor ve ancak ondan sonra sabitleniyordu. Kullanıcı: *"henüz
   * sayfanın en üstündeyken kaydırmaya başlayınca kart hareket ediyor, ilk
   * kısımda hareket etmesi çok saçma."*
   *
   * Çözüm: başlık ve şerit TEK yapışkan yığın oldu, yüksekliği ölçülüp
   * `--yapiskan-ust` olarak yayınlanıyor. Yapışkan yan kartlar üst boşluklarını
   * sabit bir sayı yerine bu değişkenden alır; şerit açılıp kapansa da hizalar
   * kendiliğinden doğru kalır ve kart HİÇ hareket etmez.
   *
   * Ölçüm ResizeObserver'la yapılır: şerit iki satıra sarabiliyor, arama
   * çubuğu genişleyip daralıyor — sabit bir sayı yazmak yanlış olurdu.
   */
  const panelSekmeleriVar = Boolean(panelSekmeleri && panelSekmeleri.length > 0);
  const mobilGizli = mobilDetayEkrani || mobilUstGizle;
  const mobilBosUst = !panelSekmeleriVar && !mobilUst && !center;
  const yiginRef = useRef<HTMLDivElement>(null);
  const [yapiskanUst, setYapiskanUst] = useState(() =>
    tahminiYapiskanUst({
      panelSekmeleriVar,
      mobilGizli,
      mobilBosUst,
      dogrulamaBandiVar: showVerifyBanner,
    })
  );
  useLayoutEffect(() => {
    const el = yiginRef.current;
    if (!el) return;
    const olc = () => {
      const olculen = Math.round(el.getBoundingClientRect().height);
      setYapiskanUst((onceki) => (onceki === olculen ? onceki : olculen));
    };
    olc();
    const gozlemci = new ResizeObserver(olc);
    gozlemci.observe(el);
    window.addEventListener("resize", olc);
    return () => {
      gozlemci.disconnect();
      window.removeEventListener("resize", olc);
    };
  }, [showVerifyBanner, panelSekmeleriVar, mobilGizli]);

  return (
    <div
      className={
        flush
          ? "flex h-screen flex-col overflow-hidden bg-slate-50 "
          : /* flex kolon: içerik kısa olsa da altbilgi `mt-auto` ile sayfanın
               altına iner (`PublicShell` ile aynı). */
            "flex min-h-screen flex-col bg-slate-50 "
      }
      /* `--sabit-serit` — bkz. `PublicShell`deki aynı satırın gerekçesi. */
      style={
        {
          "--yapiskan-ust": `${yapiskanUst}px`,
          paddingBottom: "var(--sabit-serit, 0px)",
        } as CSSProperties
      }
    >
      {/* Başlık + şerit TEK yapışkan yığın: şerit akışta kalsaydı kaydırınca
          gider, yanındaki yapışkan kartı da peşinden sürüklerdi. */}
      <a
        href="#ana-icerik"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:bg-marka focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-marka-fg focus:shadow-lg"
      >
        İçeriğe atla
      </a>
      <div
        ref={yiginRef}
        className={`sticky top-0 z-40 ${
          mobilDetayEkrani || mobilUstGizle ? "hidden md:block" : ""
        }`}
      >
        <DashboardHeader
          navItems={menuOgeleri}
          // Sekme şeridi olan panel sayfalarında beyaz, 72px panel üst barı
          // (17 Eyl 2026, Preply ölçüsü); diğer sayfalar eski görünümde.
          transparent={!(panelSekmeleri && panelSekmeleri.length > 0)}
          center={center}
          bottom={bottom}
          mobilUst={mobilUst}
          mobilSade={mobilSade}
          expanded={expanded}
          // Şerit telefonda çizilmediği için bölümler üst barın çekmecesine
          // geçer. Şeritle AYNI liste — ikisi ayrışamaz.
          panelSekmeleri={panelSekmeleri ?? undefined}
          navGri={navGri}
          mobilYuzenTetik={mobilUstGizle && !mobilDetayEkrani}
        />

        {/* Şerit yapışkan yığının İÇİNDE: akışta kalsaydı kaydırınca gider,
            sayfa değiştikçe sekmeler kaybolurdu. Yığının yüksekliği zaten
            ResizeObserver ile ölçülüp `--yapiskan-ust` olarak yayınlanıyor,
            yani şerit eklenince yapışkan kartların hizası kendiliğinden
            düzeltiliyor — hiçbir yere sabit piksel yazılmıyor. */}
        {/* TELEFONDA ŞERİT YOK (19 Eyl 2026, kullanıcı kararı): bölümler üst
            bardaki hamburger'ın açtığı çekmeceden seçilir
            (`MobilPanelCekmecesi`). Kırılım noktası `md` ve bu BİLEREK
            hamburger'ın kırılımıyla aynı — şerit hamburger'ın olmadığı bir
            bantta gizlenseydi bölümlere giden yol tamamen kapanırdı. */}
        {panelSekmeleri && panelSekmeleri.length > 0 && (
          <div className="hidden md:block">
            <PanelSekmeleri items={panelSekmeleri} />
          </div>
        )}

        {showVerifyBanner && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              className="h-5 w-5 shrink-0 text-amber-600 "
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
              />
            </svg>
            <p className="flex-1 text-sm text-amber-800 ">
              <span className="font-semibold">E-postanı doğrula.</span>{" "}
              <span className="text-amber-700 ">
                {user?.email} adresine gönderdiğimiz bağlantıya tıkla.
              </span>
            </p>
            <button
              type="button"
              onClick={() => resendVerify.mutate()}
              disabled={resendVerify.isPending || verifyCooldown > 0}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resendVerify.isPending
                ? "Gönderiliyor..."
                : verifyCooldown > 0
                  ? `Yeniden gönder (${verifyCooldown}s)`
                  : "Yeniden gönder"}
            </button>
            <button
              type="button"
              aria-label="Kapat"
              onClick={handleDismissVerifyBanner}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-amber-600 transition hover:bg-amber-100 "
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                className="h-4 w-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          </div>
        )}
      </div>

      <main
        id="ana-icerik"
        className={
          flush
            ? "min-h-0 flex-1 overflow-hidden"
            : mobilDetayEkrani
              ? "flex-1 p-0 md:p-6"
              : icerikSiki
                ? "flex-1 px-4 pb-8 pt-8 sm:px-6"
                : "flex-1 p-4 sm:p-6"
        }
      >
        {genislik ? (
          <div className={PANEL_GENISLIKLERI[genislik]}>{children}</div>
        ) : (
          children
        )}
      </main>
      {/* Footer YALNIZ herkese açık yüzeylerde (kullanıcı kararı, 23 Eyl
          2026 — Preply de panelde footer göstermez). Giriş yapmış kabukta
          herkese açık sayfalar şeridi bilerek kapatır (`sekmeler={null}`:
          keşif/arama, öğretmen listesi ve profili, kütüphane detayı); öğretmen
          ve öğrenci paneli şeritle, operatör/kurye panelleri şeritsiz açılır
          ve ikisinde de footer yoktur. */}
      {!flush && !altBilgiGizli && sekmeler === null && <SiteFooter basaDon={basaDon} />}
      {/* Çubuk HER rolde çizilir (ea4724c): panel rolleri de telefonda
          gezinmesiz kalıyordu. Tek istisna `mobilDetayEkrani` — bkz. propun
          açıklaması ve `PublicShell`deki eşi. */}
      {!mobilDetayEkrani && <MobilAltSekmeler />}
    </div>
  );
}
