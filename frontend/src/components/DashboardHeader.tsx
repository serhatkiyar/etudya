import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Avatar } from "@/components/Avatar";
import { NavbarWidget } from "@/components/NavbarWidget";
import { MobilPanelCekmecesi } from "@/components/MobilPanelCekmecesi";
import { NotificationsBell } from "@/components/NotificationsBell";
import { CuzdanIcerik, CuzdanMenuSatiri, CuzdanPaneli } from "@/components/CuzdanPaneli";
import { Modal } from "@/components/ui/Modal";
import { PlainButton } from "@/components/ui/PlainButton";
import { MesajlarPaneli } from "@/components/mesaj/MesajlarPaneli";
import { PersonalizeModal } from "@/components/PersonalizeModal";
import { Icon } from "@/components/AppIcon";
import { useAuthStore } from "@/store/authStore";
import { useNavPrefsStore } from "@/store/navPrefsStore";
import { useLogout } from "@/hooks/useLogout";
import { useMessagesUnreadCount } from "@/hooks/useMessages";
import { useUnreadCount } from "@/hooks/useNotifications";
import { roleHome } from "@/lib/roles";
import { resolveSurface } from "@/lib/navPrefs";
import { ROUTES } from "@/lib/routes";
import { DENEMELER_ACIK, KUTUPHANELER_ACIK } from "@/lib/ozellikBayraklari";
import { ROLE_IDS } from "@/types";
import type { NavItem } from "@/lib/nav";

const COK_KATEGORI = KUTUPHANELER_ACIK || DENEMELER_ACIK;

// Üst bar ikonları (22 Eyl 2026, kullanıcı kararı): hangi sayfada olduğumuza
// BAKMADAN her zaman siyah, yalnız gerçek imleç hover'ında turuncu — aktif
// rotaya göre ayrı bir "seçili" rengi YOK (önceki `isActive` dalı kaldırıldı).
// Hover'da arka plan KUTUSU/sınırı YOK (kullanıcı kararı, 22 Eyl 2026) —
// yalnız renk değişir, çevresinde görünür bir kutu belirmez.
const navIconClass =
  "relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-900 transition hover:text-marka-metin";

// Hesap menüsündeki satırlar da aynı kural: her zaman siyah, hover'da turuncu,
// mevcut rotayla eşleşen satır ayrıca vurgulanmaz (kullanıcı kararı, 22 Eyl 2026).
const menuItemClass =
  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium leading-6 text-slate-900 transition hover:bg-slate-50 hover:text-marka-metin";

function SayiRozeti({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="absolute right-0.5 top-0.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
      {n > 9 ? "9+" : n}
    </span>
  );
}

interface DashboardHeaderProps {
  navItems?: NavItem[];
  /** true iken header şeffaf/sticky (landing üzerinde); değilse panel düz beyaz. */
  transparent?: boolean;
  /** Navbar'ın ortasına yerleşen içerik (Landing'de kategori çubuğu). */
  center?: ReactNode;
  /** Navbar'ın altına yerleşen ikinci satır (Landing'de arama çubuğu). */
  bottom?: ReactNode;
  /**
   * Telefonda (yalnız `<md`) EN ÜSTTE, kategori şeridinin de üstünde duran
   * içerik — ana sayfada tek satırlık arama tetikleyicisi.
   */
  mobilUst?: ReactNode;
  /**
   * Telefonda logo ve hesap ikonlarını üst bardan KALDIR. Gerekçe ve sınırı
   * için `PublicNavbar`daki aynı adlı prop'un notuna bakınız: bayrak yalnız
   * `MobilAltSekmeler` çizen yüzeylerde açılabilir, yoksa hesaba giden yol
   * kapanır. Bugün tek veren `Landing`dir.
   */
  mobilSade?: boolean;
  /** false iken alt arama satırı yumuşakça katlanır (Landing scroll daralması). */
  expanded?: boolean;
  /**
   * PANEL BÖLÜMLERİ — telefondaki çekmecede listelenir.
   *
   * Yatay şerit `<sm`de çizilmediği için (bkz. `MobilPanelCekmecesi`) bu bant
   * içinde bölümlere giden TEK yol çekmecedir. Kabuk şeride ne veriyorsa
   * aynısını buraya da verir; iki liste ayrışamaz.
   */
  panelSekmeleri?: NavItem[];
  /**
   * Gri (`#f4f4f4`) üst bar — YALNIZ keşfet/arama ekranları açar (ana sayfa,
   * öğretmen listesi, kütüphane listesi). Kullanıcı kararı, 23 Eyl 2026: diğer
   * bütün ekranlarda üst bar sayfa zeminiyle (`slate-50`) aynı renktedir,
   * yalnız alt çizgi kalır.
   */
  navGri?: boolean;
  /**
   * Kabuk `<md`de üst barı gizlediğinde (`mobilUstGizle`) çekmeceye erişimin
   * kapanmaması için mobil menü tetikleyicisini yüzen düğme olarak portallar.
   */
  mobilYuzenTetik?: boolean;
}

// Oturum içi üst bar: logo + rol bazlı nav ikonları + bildirim zili + hesap
// menüsü (profil, ayarlar, tema, çıkış). Hem DashboardShell hem Landing kullanır.
export function DashboardHeader({ navItems, transparent = false, center, bottom, mobilUst, mobilSade = false, expanded = true, panelSekmeleri, navGri = false, mobilYuzenTetik = false }: DashboardHeaderProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();
  const home = roleHome(user?.role_id);
  const canMessageRole =
    user?.role_id === ROLE_IDS.CLIENT ||
    user?.role_id === ROLE_IDS.TUTOR ||
    user?.role_id === ROLE_IDS.LIBRARY_OPERATOR;
  const { data: msgUnreadCounts } = useMessagesUnreadCount();
  const msgUnread = canMessageRole ? (msgUnreadCounts?.inbox ?? 0) : 0;
  const { data: bildirimOkunmamis = 0 } = useUnreadCount();
  // Telefonda hamburger'ın tek rozeti — mesaj ve bildirim ayrı ayrı
  // görünmüyor (o ayrım çekmecenin içinde), yalnız "okunmamış bir şey var mı".
  const mobilOkunmamisToplam = msgUnread + bildirimOkunmamis;

  const [menuOpen, setMenuOpen] = useState(false);
  // Mobil: cüzdan içeriği çekmeceden AÇILIR ama çekmece kapanınca yaşasın
  // diye pencere durumu burada tutulur.
  const [cuzdanAcik, setCuzdanAcik] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [personalizeOpen, setPersonalizeOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  // Close mobile menu on navigation
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAccountOpen(false);
        accountBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  // Kullanıcının Kişiselleştir'den ayarladığı kısayol düzeni (rol bazlı).
  // İki bağımsız yüzey: üst bar ikonları + profil (yan) menüsü.
  const roleId = user?.role_id;
  const navPrefs = useNavPrefsStore((s) =>
    roleId != null ? s.byRole[roleId] : undefined
  );
  /**
   * ÜST BARDA TEK KISAYOL: Favorilerim.
   *
   * Buraya eskiden rol menüsünün tamamı ikon olarak basılıyordu (öğrencide
   * beş, eğitmende altı ikon) ve aynı bağlantılar avatar açılırında zaten
   * duruyordu — yani üst bar, menünün eksiksiz bir KOPYASIYDI. Kullanıcı
   * kararı (6 Eyl): kalabalık kalksın, her şey menüden açılsın.
   *
   * Hiçbir şey erişilemez olmuyor: yan menüde varsayılan görünürlük
   * `defaultVisible("sidebar", …)` her öğe için `true`, yani açılır menü
   * kaldırılan ikonların ÜST KÜMESİ.
   *
   * Rolden değil `navItems`ten türetilir: rol kontrolü (`role_id === CLIENT`)
   * iki yüzeyde ayrı ayrı yazılıydı ve mobil tarafta bir kez zaten yanlış
   * yazılmıştı — eğitmenin ve operatörün üst barında kendilerine ait olmayan,
   * boş açılan bir Favoriler ikonu duruyordu. Tek türev, iki yüzey.
   */
  const favoriKisayolu = useMemo(
    () =>
      (navItems ?? []).find(
        (i) => i.to === ROUTES.favorites && !i.yakinda && i.ustBarda !== false
      ),
    [navItems]
  );
  const sidebarItems = useMemo(
    () =>
      resolveSurface(navItems ?? [], navPrefs?.sidebar, "sidebar").filter(
        (i) => i.visible
      ),
    [navItems, navPrefs]
  );

  /**
   * `panomGizle`: çekmecede panel BÖLÜMLERİ zaten listeleniyorsa "Panom"
   * satırı çizilmez — ikisi de `/pano`ya gider ve yan yana durunca tam olarak
   * kullanıcının itiraz ettiği çiftlenmeyi üretirler (19 Eyl 2026).
   *
   * Masaüstü açılırında satır KALIR ve kalmalıdır: ana sayfada (Landing) şerit
   * çizilmez, panele dönüşün tek yolu odur (nöbetçi: `panoSeridi.test.tsx`
   * "eğitmen menüsünün ilk satırı PANOM").
   */
  const cikisDugmesi = (onClick: () => void) => (
    <button
      onClick={() => {
        onClick();
        logout();
      }}
      className="flex w-full items-center rounded-lg py-2.5 pl-11 pr-3 text-left text-base font-medium leading-6 text-slate-900 transition hover:bg-slate-50 hover:text-marka-metin"
    >
      Oturumu kapat
    </button>
  );

  /**
   * EĞİTMENİN AVATAR MENÜSÜ — sabit liste (kullanıcı kararı, 22 Eyl 2026):
   * Mesajlar · Öğrenciler · Takvim · Analizler · Profilim · Ayarlar · Yardım ·
   * Oturumu kapat.
   * Yalnız masaüstü açılır menüsünde; mobil çekmece kendi düzenini (panel
   * bölümleri + hesap satırları) korur. Favorilerim masaüstünde yalnız bu
   * menüdeydi ve çıktı — çekmecede duruyor.
   */
  /**
   * ÖĞRENCİNİN AVATAR MENÜSÜ — sabit liste (kullanıcı kararı, 22 Eyl 2026):
   * Genel Bakış · Mesajlar · Derslerim · Favorilerim · Ayarlar · Yardım ·
   * Oturumu kapat. Bildirimler satırı yok; tam sayfaya üst bardaki zilin
   * panelindeki "Tüm bildirimleri gör" götürür.
   */
  const ogrenciMenusu = (onClick: () => void) => (
    <>
      <NavLink to={ROUTES.bookings} onClick={onClick} className={menuItemClass}>
        <Icon name="clipboard" className="h-5 w-5" />
        Genel Bakış
      </NavLink>
      <NavLink to={ROUTES.home} onClick={onClick} className={menuItemClass}>
        <Icon name="search" className="h-5 w-5" />
        Keşfet
      </NavLink>
      <NavLink to={ROUTES.favorites} onClick={onClick} className={menuItemClass}>
        <Icon name="favorites" className="h-5 w-5" />
        Favorilerim
      </NavLink>
      <NavLink to={ROUTES.notifications} onClick={onClick} className={menuItemClass}>
        <Icon name="notifications" className="h-5 w-5" />
        Bildirimler
        {bildirimOkunmamis > 0 && (
          <span className="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
            {bildirimOkunmamis > 9 ? "9+" : bildirimOkunmamis}
          </span>
        )}
      </NavLink>
      <NavLink to={ROUTES.settings} onClick={onClick} className={menuItemClass}>
        <Icon name="settings" className="h-5 w-5" />
        Ayarlar
      </NavLink>
      <NavLink to={ROUTES.faq} onClick={onClick} className={menuItemClass}>
        <Icon name="help" className="h-5 w-5" />
        Yardım
      </NavLink>
      <div className="my-1 border-t border-slate-200 " />
      {cikisDugmesi(onClick)}
    </>
  );

  const egitmenMenusu = (onClick: () => void) => (
    <>
      <NavLink to={ROUTES.bookings} onClick={onClick} className={menuItemClass}>
        <Icon name="clipboard" className="h-5 w-5" />
        Genel Bakış
      </NavLink>
      <NavLink to={ROUTES.tutors} onClick={onClick} className={menuItemClass}>
        <Icon name="search" className="h-5 w-5" />
        Keşfet
      </NavLink>
      <NavLink to={ROUTES.favorites} onClick={onClick} className={menuItemClass}>
        <Icon name="favorites" className="h-5 w-5" />
        Favorilerim
      </NavLink>
      <NavLink to={ROUTES.notifications} onClick={onClick} className={menuItemClass}>
        <Icon name="notifications" className="h-5 w-5" />
        Bildirimler
        {bildirimOkunmamis > 0 && (
          <span className="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
            {bildirimOkunmamis > 9 ? "9+" : bildirimOkunmamis}
          </span>
        )}
      </NavLink>
      <NavLink to={ROUTES.settings} onClick={onClick} className={menuItemClass}>
        <Icon name="settings" className="h-5 w-5" />
        Ayarlar
      </NavLink>
      <NavLink to={ROUTES.faq} onClick={onClick} className={menuItemClass}>
        <Icon name="help" className="h-5 w-5" />
        Yardım
      </NavLink>
      <div className="my-1 border-t border-slate-200 " />
      {cikisDugmesi(onClick)}
    </>
  );

  const accountLinks = (
    onClick: () => void,
    panomGizle = false,
    ayarlarGizle = false
  ) => {
    return (
      <>
        {/* MENÜNÜN İLK SATIRI ROLE GÖRE DEĞİŞİR (kullanıcı kararı, 8 Eyl 2026).
            Öğretmende "Panom" → `/pano`: şeridi olan tek rol odur ve ana
            sayfada (Landing) şerit çizilmediği için panele dönüş yolu bu
            satırdır. Kullanıcı: *"hesabım tıklamıcaz menüden Panom yazıcak
            ona tıklayacağız."* Öğrenci de Modül 4'te (18 Eyl 2026) şeride
            kavuştu ve aynı satırı aldı; onun "Hesabım"ı şeritte duruyor.
            Diğer rollerde şerit yok, giriş yine hesap sayfasıdır. */}
        {user?.role_id === ROLE_IDS.TUTOR || user?.role_id === ROLE_IDS.CLIENT ? (
          panomGizle ? null : (
            <NavLink to={ROUTES.bookings} onClick={onClick} className={menuItemClass}>
              <Icon name="clipboard" className="h-5 w-5" />
              Genel Bakış
            </NavLink>
          )
        ) : (
          <NavLink to={ROUTES.profile} onClick={onClick} className={menuItemClass}>
            <Icon name="profile" className="h-5 w-5" />
            Hesabım
          </NavLink>
        )}
        {/* Admin artık kökten panele ZORLA yönlendirilmiyor (29 Ağu: admin de
            özel ders yüzeyini gezebilmeli); panele dönüş yolu bu menüde durur. */}
        {user?.role_id === ROLE_IDS.ADMIN && (
          <NavLink to={ROUTES.adminNew} onClick={onClick} className={menuItemClass}>
            <Icon name="settings" className="h-5 w-5" />
            Yönetim Paneli
          </NavLink>
        )}
        {sidebarItems.map((l) =>
          // Donmuş bölüm: bağlantı DEĞİL. `NavLink`e `aria-disabled` eklemek
          // yetmezdi — anchor `href`i taşımaya ve tıklamayı yutmaya devam
          // ederdi (bkz. lib/ozellikBayraklari.ts).
          l.yakinda ? (
            <span
              key={l.to}
              aria-disabled="true"
              tabIndex={-1}
              className={`${menuItemClass} cursor-default opacity-60`}
            >
              {l.icon && <Icon name={l.icon} className="h-5 w-5" />}
              {l.label}
            </span>
          ) : (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            onClick={onClick}
            className={menuItemClass}
          >
            {l.icon && <Icon name={l.icon} className="h-5 w-5" />}
            {l.label}
            {l.to === ROUTES.messages && msgUnread > 0 && (
              <span className="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                {msgUnread > 9 ? "9+" : msgUnread}
              </span>
            )}
          </NavLink>
          )
        )}

        {/* BİLDİRİMLER — üst bardaki zil kalkınca buraya taşındı.
            Zil, `/bildirimler` sayfasına giden TEK yoldu: rota hiçbir rol nav
            listesinde yok. Kaldırıp menüye koymasaydık ekran erişilemez
            kalırdı (nöbetçi: `__guards__/ustBarSadeligi.test.tsx`). */}
        <NavLink to={ROUTES.notifications} onClick={onClick} className={menuItemClass}>
          <Icon name="notifications" className="h-5 w-5" />
          Bildirimler
          {bildirimOkunmamis > 0 && (
            <span className="ml-auto inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
              {bildirimOkunmamis > 9 ? "9+" : bildirimOkunmamis}
            </span>
          )}
        </NavLink>

        {/* Etiket sayfanın kendi başlığıyla aynı ("Ayarlar", 17 Eyl 2026).
            Öğretmende bu satır artık hesabın TEK girişi: "Hesabım" sekmesi
            şeritten kalktı ve içeriği gerçek sahiplerine dağıldı. */}
        {!ayarlarGizle && (
          <NavLink to={ROUTES.settings} onClick={onClick} className={menuItemClass}>
            <Icon name="settings" className="h-5 w-5" />
            Ayarlar
          </NavLink>
        )}
        <NavLink to={ROUTES.faq} onClick={onClick} className={menuItemClass}>
          <Icon name="help" className="h-5 w-5" />
          Yardım
        </NavLink>
        <div className="my-1 border-t border-slate-200 " />
        {cikisDugmesi(onClick)}
      </>
    );
  };

  const mobilIcerikBos = transparent && !mobilUst && !center;
  const logoAriaLabel =
    user?.role_id === ROLE_IDS.TUTOR ? "Etudya genel bakış" : "Etudya ana sayfa";
  const sekmelerdeAyarlarVar = Boolean(
    panelSekmeleri?.some((s) => s.to === ROUTES.settings)
  );

  // transparent (landing) modunda logo ve padding'i public navbar ile birebir
  // eşitleriz; panel modunda mevcut (biraz daha küçük) ölçüler korunur.
  // px/py header elementine değil iç wrapper'a taşındı; böylece bottom slot
  // kendi max-width'ini bağımsız yönetebiliyor (çift girintileme önlenir).
  const headerClass = transparent
    // Zemin: keşfet ekranlarında gri #f4f4f4 (16 Eyl 2026), diğerlerinde sayfa
    // zemini slate-50 (23 Eyl 2026) — bkz. `navGri`.
    ? mobilIcerikBos
      ? `sticky top-0 z-40 border-b-0 bg-transparent md:border-b md:border-slate-200 ${
          navGri ? "md:bg-[#f4f4f4]/95" : "md:bg-slate-50/95"
        } md:backdrop-blur-md`
      : `sticky top-0 z-40 border-b border-slate-200 ${
          navGri ? "bg-[#f4f4f4]/95" : "bg-slate-50/95"
        } backdrop-blur-md `
    // Panel üst barı sayfa zemininde (slate-50) — 23 Eyl 2026 kullanıcı kararı:
    // üst bar sayfadan ayrışmasın, yalnız alt çizgi kalsın (17 Eyl'de beyazdı).
    // TELEFONDA BAR YOK (19 Eyl 2026, kullanıcı kararı). Satır `<md`de `h-0`a
    // iner, üç çizgi `absolute` olarak içeriğin ilk satırının sağına oturur.
    // `≥md`de bar aynen durur.
    : "border-b-0 bg-transparent md:border-b md:border-slate-200 md:bg-slate-50 ";
  /* `mobilSade` iken DOLGU DA GİZLENİR (16 Eyl 2026, ölçüldü): satır
     `hidden md:flex` olsa da dolgu bu sarmalayıcıda kaldığı için telefonda
     arama hapının üstünde 28px boş bant kalıyordu — anonim kabukta
     (`PublicNavbar`) dolgu gizlenen satırın kendisinde olduğundan orada
     yoktu; giriş yapınca "boşluk belirdi" sanılan fark buydu. */
  const innerPad = transparent
    ? mobilIcerikBos
      ? `px-4 md:px-8 py-0 md:py-3 ${mobilSade ? "hidden md:block" : ""}`
      : `px-4 md:px-8 py-3 ${mobilSade ? "hidden md:block" : ""}`
    : `px-4 md:px-6 ${mobilSade ? "hidden md:block" : ""}`;
  // PublicNavbar ile birebir aynı kırılımlar: 768–949px simge logo,
  // 950–1279px `h-7` yazılı logo, ≥1280px `xl:h-8`.
  const logoCompactClass = "hidden h-8 w-auto object-contain md:block min-[950px]:hidden";
  const logoClass = "block h-7 w-auto object-contain md:hidden min-[950px]:block min-[950px]:h-7 xl:h-8";

  const mobilMenuDugmesi = (yuzen: boolean) => (
    <PlainButton
      aria-label={
        // Rozet kapalıyken de görünür: rakamı görmeyen (ekran okuyucu)
        // kullanıcı da okunmamışı bilsin (20 Eyl 2026).
        mobilOkunmamisToplam > 0
          ? `Menüyü aç, ${mobilOkunmamisToplam} okunmamış`
          : "Menüyü aç/kapat"
      }
      aria-expanded={menuOpen}
      onClick={() => setMenuOpen((o) => !o)}
      className={
        yuzen
          ? "fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 z-40 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-sm transition hover:bg-slate-50 hover:text-slate-900 md:hidden"
          : "relative inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg p-2 text-slate-600 transition hover:bg-slate-100"
      }
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        className="h-6 w-6"
        aria-hidden
      >
        {menuOpen ? (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18 18 6M6 6l12 12"
          />
        ) : (
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5"
          />
        )}
      </svg>
      {!menuOpen && <SayiRozeti n={mobilOkunmamisToplam} />}
    </PlainButton>
  );

  return (
    <>
    <header className={headerClass}>
      <div className={innerPad}>
      <div
        className={`relative mx-auto w-full max-w-screen-2xl justify-between gap-3 ${
          // Telefonda satır YER KAPLAMAZ (`h-0`): üç çizgi `absolute` olarak
          // çizilir, sayfa en tepeden başlar. `≥md`de masaüstü yükseklikleri.
          transparent
            ? mobilIcerikBos
              ? "h-0 items-center md:h-auto"
              : "items-center"
            : "h-0 items-start md:h-[72px] md:items-center"
        } ${mobilSade ? "hidden md:flex" : "flex"}`}
      >
        {/* LOGO TELEFONDA YOK (19 Eyl 2026, kullanıcı kararı): girişli kabukta
            telefonda üst bar tamamen boşalır, sağ üstte yalnız üç çizgi kalır.
            Ana sayfaya dönüş kapanmıyor — alt sekme çubuğunun "Keşfet"i ve
            çekmecedeki satırlar duruyor. */}
        <div className="hidden flex-1 items-center justify-start gap-2.5 md:flex">
          <Link
            to={home}
            className="group flex shrink-0 items-center gap-2 transition hover:opacity-90"
            aria-label={logoAriaLabel}
          >
            <NavbarWidget logoClass={logoClass} logoCompactClass={logoCompactClass} />
          </Link>
          {user?.role_id === ROLE_IDS.TUTOR && !transparent && (
            <Link
              to={ROUTES.home}
              aria-label="Keşfet ana sayfası"
              className="inline-flex shrink-0 items-center gap-1 pt-1 text-sm font-semibold text-marka-metin-hover transition hover:text-marka-metin"
            >
              <span>Keşfet</span>
              <span aria-hidden="true">&gt;</span>
            </Link>
          )}
        </div>

        {/* Navbar ortası — kategori çubuğu (yalnız Landing'de geçilir) */}
        {center && (
          <div className="hidden shrink-0 justify-center md:flex">
            {center}
          </div>
        )}

        {/* Masaüstü: nav ikonları + avatar dropdown */}
        <div className="hidden flex-1 shrink-0 items-center justify-end gap-0 md:flex">
          {/* ÜK-2 (17 Eyl 2026'da güncellendi): mesaj + bildirim + favori.
              Preply gibi okunmamış sayılar doğrudan üst barda görünür.
              Mesajlar sayfasındaYSAK düz link (zaten oradayız); değilsek
              bildirim ziliyle AYNI desende bir önizleme paneli açılır
              (kullanıcı kararı, 22 Eyl 2026 — Preply referansı: "mesajlar
              sayfasında değilken tam sayfa yerine panel açılsın"). */}
          {/* Öğretmen cüzdanı (Preply deseni, 23 Eyl 2026): ayrı kazançlar
              ekranı yok; bakiye + "Para çek" + geçmiş CSV bu kutuda. */}
          {user?.role_id === ROLE_IDS.TUTOR && <CuzdanPaneli />}
          {canMessageRole && (
            location.pathname.startsWith(ROUTES.messages) ? (
              <NavLink to={ROUTES.messages} title="Mesajlar" aria-label="Mesajlar" className={navIconClass}>
                <Icon name="messages" className="h-6 w-6" />
                <SayiRozeti n={msgUnread} />
              </NavLink>
            ) : (
              <MesajlarPaneli />
            )
          )}
          {/* Zil tam sayfaya GİTMEZ, açılır panel açar (kullanıcı kararı,
              22 Eyl 2026: "modal açılması yerine tam sayfa açılıyor,
              düzelt" — ÜK-2'nin 17 Eyl 2026 kararını GÜNCELLİYOR). Admin
              başlığında (`AdminPageHeader.tsx`) zaten aynı bileşen
              kullanılıyordu — panelin kendi altındaki "Tüm bildirimleri
              gör" tam sayfaya gidiyor, o yol kapanmadı. */}
          <NotificationsBell />
          {favoriKisayolu && (
            <NavLink
              to={favoriKisayolu.to}
              title={favoriKisayolu.label}
              aria-label={favoriKisayolu.label}
              className={navIconClass}
            >
              <Icon name={favoriKisayolu.icon ?? "favorites"} className="h-6 w-6" />
            </NavLink>
          )}


          <div ref={accountRef} className="relative ml-2">
            {/* Hover'da HİÇBİR ŞEY olmaz (kullanıcı kararı, 22 Eyl 2026) —
                önceki `hover:ring-slate-300` kaldırıldı. Avatar da bir tık
                büyüdü: `xs`(32px) → `sm`(36px). */}
            <button
              ref={accountBtnRef}
              type="button"
              aria-label="Hesap menüsü"
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              onClick={() => setAccountOpen((o) => !o)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
            >
              <Avatar name={user?.full_name ?? "?"} avatar_url={user?.avatar_url} size="sm" />
            </button>
            {accountOpen && (
              <div
                role="menu"
                aria-label="Hesap menüsü"
                className="absolute right-0 top-full z-40 mt-3 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-[0_8px_32px_rgba(18,17,23,0.15)]"
              >

                <div className="mt-1 flex flex-col">
                  {user?.role_id === ROLE_IDS.TUTOR ? (
                    egitmenMenusu(() => setAccountOpen(false))
                  ) : user?.role_id === ROLE_IDS.CLIENT ? (
                    ogrenciMenusu(() => setAccountOpen(false))
                  ) : (
                    accountLinks(() => {
                      setAccountOpen(false);
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* MOBİL: YALNIZ ÜÇ ÇİZGİ (19 Eyl 2026, kullanıcı kararı).
            Kabuk `mobilUstGizle` ile üst barı gizlediyse tetikleyici aşağıda
            portal üzerinden yüzen düğme olarak çizilir. */}
        {!mobilYuzenTetik && (
          <div className="absolute right-0 top-2 z-10 flex items-center gap-0 md:hidden">
            {mobilMenuDugmesi(false)}
          </div>
        )}
      </div>
      </div>{/* /innerPad */}

      {/* Telefonda (yalnız `<md`) kompakt marka logosu + arama tetikleyicisi tek satırda. */}
      {mobilUst && (
        <div className="flex items-center gap-3 px-4 py-2.5 md:hidden">
          {mobilSade && (
            <Link
              to={home}
              aria-label={logoAriaLabel}
              className="flex shrink-0 items-center transition hover:opacity-90"
            >
              <img
                src="/logo.svg"
                alt=""
                aria-hidden
                className="h-6 w-auto object-contain"
              />
            </Link>
          )}
          <div className="min-w-0 flex-1">{mobilUst}</div>
        </div>
      )}
      {center && COK_KATEGORI && (
        <div className="pb-3 md:hidden">
          {center}
        </div>
      )}

      {bottom && (
        <div
          className={`overflow-hidden transition-all duration-300 ease-out ${
            expanded ? "max-h-24 opacity-100" : "max-h-0 opacity-0"
          }`}
        >
          {bottom}
        </div>
      )}

    </header>

    {mobilYuzenTetik &&
      typeof document !== "undefined" &&
      createPortal(mobilMenuDugmesi(true), document.body)}

    {/* MOBİL MENÜ = SAĞDAN AÇILAN ÇEKMECE (19 Eyl 2026, kullanıcı kararı).
        Eskiden hamburger, hesap satırlarını üst barın ALTINA açıyordu ve
        sayfayı aşağı itiyordu; panel bölümleri ise ayrı bir yatay şeritteydi.
        Şerit telefonda kalktı, bölümler buraya taşındı — hamburger artık tek
        gezinme kapısı. Portal ve odak tuzağı gerekçesi bileşenin başında. */}
    <MobilPanelCekmecesi
      open={menuOpen}
      onClose={() => setMenuOpen(false)}
      sekmeler={panelSekmeleri}
    >
      {user?.role_id === ROLE_IDS.TUTOR && (
        <CuzdanMenuSatiri
          className={menuItemClass}
          onAc={() => {
            setMenuOpen(false);
            setCuzdanAcik(true);
          }}
        />
      )}
      {accountLinks(
        () => setMenuOpen(false),
        Boolean(panelSekmeleri && panelSekmeleri.length > 0),
        sekmelerdeAyarlarVar
      )}
    </MobilPanelCekmecesi>

    {cuzdanAcik && (
      <Modal open onClose={() => setCuzdanAcik(false)} title="Cüzdan" maxWidth="max-w-sm">
        <CuzdanIcerik />
      </Modal>
    )}

    {personalizeOpen && (
      <PersonalizeModal
        onClose={() => setPersonalizeOpen(false)}
        navItems={navItems}
        roleId={roleId}
      />
    )}
    </>
  );
}
