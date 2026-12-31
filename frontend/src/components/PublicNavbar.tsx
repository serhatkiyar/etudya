import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useKayitAcik } from "@/hooks/useKayitAcik";
import { useGirisAdresi } from "@/hooks/useGirisKapisi";
import {
  DENEMELER_ACIK,
  KUTUPHANELER_ACIK,
} from "@/lib/ozellikBayraklari";
import { ROUTES } from "@/lib/routes";

const COK_KATEGORI = KUTUPHANELER_ACIK || DENEMELER_ACIK;

// Anonim (oturumsuz) yüzeyin ortak üst barı.
// `center`: navbar'ın ortasına yerleşen içerik (çoklu kategori veya arama sayfası).
// `bottom`: navbar'ın altına yerleşen ikinci satır.
export function PublicNavbar({
  center,
  bottom,
  mobilUst,
  mobilSade = false,
  expanded = true,
  navGri = false,
}: {
  center?: ReactNode;
  bottom?: ReactNode;
  mobilUst?: ReactNode;
  mobilSade?: boolean;
  expanded?: boolean;
  navGri?: boolean;
}) {
  const { pathname } = useLocation();
  const kayitAcik = useKayitAcik();
  const girisAdresiDegeri = useGirisAdresi();
  const egitmenKayitAdresi = useGirisAdresi("register", "tutor");

  // Tek dikey modunda ve ortada arama/kategori yokken soldan hizalı yatay
  // navigasyon menüsü (Preply çizgisi: ana sayfada #78A9F5 hero ile tek parça).
  const yatayMenu = !COK_KATEGORI && !center;
  const heroUstunde = yatayMenu && pathname === "/";

  const linkSinifi = (aktif: boolean) =>
    `inline-flex min-h-[40px] items-center whitespace-nowrap text-[15px] text-slate-950 ${
      aktif ? "font-bold" : "font-semibold"
    }`;

  const ustBarYuzeyi = heroUstunde
    ? "border-b border-transparent bg-[#78A9F5] text-slate-950"
    : yatayMenu
      ? "border-b border-slate-200/80 bg-white/95 backdrop-blur-md"
      : `border-b border-slate-200 ${
          navGri ? "bg-[#f4f4f4]/95" : "bg-slate-50/95"
        } backdrop-blur-md`;

  return (
    <header className={`relative z-40 transition-colors duration-200 ${ustBarYuzeyi}`}>
      <div className="mx-auto max-w-screen-2xl px-4 md:px-10 lg:px-14">
        <div
          className={`h-[72px] w-full items-center justify-between gap-4 ${
            mobilSade ? "hidden md:flex" : "flex"
          }`}
        >
          {/* Sol: Logo + (yatayMenu aktifse) soldan hizalı yatay navigasyon */}
          <div className={`flex items-center ${center ? "flex-1 justify-start" : "gap-7"}`}>
            <Link
              to="/"
              aria-label="Etudya ana sayfa"
              className="group flex shrink-0 items-center gap-2 transition hover:opacity-90"
            >
              <img
                src="/logo-compact.svg"
                alt=""
                aria-hidden
                className={`hidden h-8 w-auto object-contain md:block min-[950px]:hidden ${
                  heroUstunde ? "brightness-0" : ""
                }`}
              />
              <img
                src={heroUstunde ? "/logo-yatay-siyah.svg" : "/logo.svg"}
                alt=""
                aria-hidden
                className="block h-7 w-auto object-contain md:hidden min-[950px]:block min-[950px]:h-7 xl:h-8"
              />
            </Link>

            {yatayMenu && (
              <nav
                aria-label="Ana menü"
                className="hidden items-center gap-6 md:flex lg:gap-7"
              >
                <Link
                  to={ROUTES.tutors}
                  className={linkSinifi(pathname.startsWith("/egitmenler"))}
                >
                  Öğretmen Bul
                </Link>
                {kayitAcik && (
                  <Link
                    to={egitmenKayitAdresi}
                    className={linkSinifi(false)}
                  >
                    Ders Ver
                  </Link>
                )}
                <Link
                  to={ROUTES.studyNotes}
                  className={linkSinifi(pathname.startsWith(ROUTES.studyNotes))}
                >
                  Ders Notları
                </Link>
                <Link
                  to={ROUTES.blog}
                  className={linkSinifi(pathname.startsWith(ROUTES.blog))}
                >
                  Blog
                </Link>
              </nav>
            )}
          </div>

          {center && (
            <div className="hidden shrink-0 justify-center md:flex">
              {center}
            </div>
          )}

          {/* Sağ: Yardım (?) ikonu + keskin çerçeveli Giriş Yap */}
          <div className={`flex shrink-0 items-center justify-end gap-2 sm:gap-3 ${center ? "flex-1" : ""}`}>
            {!yatayMenu && kayitAcik && (
              <Link
                to={egitmenKayitAdresi}
                className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200/60 hover:text-slate-900 active:scale-95"
              >
                Ders Ver
              </Link>
            )}
            <Link
              to={ROUTES.faq}
              aria-label="Yardım ve Sık Sorulan Sorular"
              title="Sık Sorulan Sorular"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
                heroUstunde
                  ? "text-slate-950 hover:bg-slate-950/10"
                  : pathname === ROUTES.faq
                    ? "text-marka-metin hover:bg-slate-100"
                    : "text-slate-800 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              <svg
                className="h-[21px] w-[21px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9.5" />
                <path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.8c0 1.6-2.4 2.1-2.4 3.4" />
                <circle cx="12" cy="16.8" r="0.6" fill="currentColor" stroke="none" />
              </svg>
            </Link>
            <Link
              to={girisAdresiDegeri}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border-[1.75px] border-slate-950 bg-transparent px-4 text-sm font-semibold text-slate-950 transition hover:bg-slate-950 hover:text-white active:scale-[0.98]"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <path d="M10 17l5-5-5-5" />
                <path d="M15 12H3" />
              </svg>
              <span>Giriş Yap</span>
            </Link>
          </div>
        </div>
      </div>
      {/* Telefonda (yalnız `<md`) kompakt marka logosu + arama tetikleyicisi
          tek satırda (NN/g: marka kimliği ilk ekranda görünür kalmalı). */}
      {mobilUst && (
        <div className="flex items-center gap-3 px-4 py-2.5 md:hidden">
          {mobilSade && (
            <Link
              to="/"
              aria-label="Etudya ana sayfa"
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
  );
}
