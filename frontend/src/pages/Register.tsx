import { Link, useNavigate, useSearchParams } from "react-router-dom";

import type { RegisterRole } from "@/api/auth";

import { KayitAkisi } from "@/components/KayitAkisi";
import { Seo } from "@/components/Seo";
import { useKayitAcik } from "@/hooks/useKayitAcik";
import { googleHataMetni } from "@/lib/googleHata";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { ROUTES } from "@/lib/routes";

/**
 * Kayıt sayfası — kabuk.
 *
 * Formun kendisi `components/KayitAkisi.tsx` içindedir ve giriş penceresiyle
 * ORTAKTIR: akış üç adıma bölününce (e-posta → ad/soyad → şifre) aynı formu
 * iki yerde tutmak kaçınılmaz olarak ayrışma üretirdi. Adımların gerekçesi ve
 * onay metninin kutu yerine cümle olma sebebi o dosyanın başlığındadır.
 */
export default function Register() {
  // Rol ekranda SORULMAZ, geldiğin yoldan belli olur: "Ders Ver" düğmesi
  // `?role=tutor` gönderir, diğer her yol üye kaydıdır. Pencere sürümü de
  // aynı parametreyi okuyor; iki yüzey ayrışmasın diye kural tek.
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const kayitAcik = useKayitAcik();
  const rol = params.get("role") === "tutor" ? "tutor" : "client";
  const git = guvenliDonusYolu(params.get("git"));
  const girisHedefi = git
    ? `${ROUTES.login}?git=${encodeURIComponent(git)}`
    : ROUTES.login;
  const googleHatasi = googleHataMetni(params.get("hata"));

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 ">
      <Seo
        title="Kayıt ol"
        description="Etudya'ya ücretsiz kayıt ol."
        canonicalPath={ROUTES.register}
        noindex
      />
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-100 ">
        <Link to="/" aria-label="Etudya ana sayfa" className="mb-6 inline-block">
          <img src="/logo.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
        </Link>

        {!kayitAcik ? (
          <>
            <h1 className="text-lg font-bold text-slate-900">
              Kayıtlar şu anda kapalı
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Yeni üye kaydı geçici olarak durduruldu. Mevcut hesabınız varsa
              giriş yapabilirsiniz.
            </p>
            <Link
              to={girisHedefi}
              className="mt-5 block w-full rounded-xl bg-marka px-4 py-3 text-center text-sm font-semibold text-marka-fg transition hover:bg-marka-hover"
            >
              Giriş Yap
            </Link>
          </>
        ) : (
          <>
            {googleHatasi && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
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
                <span>{googleHatasi}</span>
              </div>
            )}
            <KayitAkisi
              baslangicRolu={rol as RegisterRole}
              onGirisYap={(eposta) =>
                navigate(girisHedefi, { state: { email: eposta } })
              }
              girisBaglantisi={
                <p className="mt-6 text-center text-sm text-slate-500 ">
                  Zaten hesabın var mı?{" "}
                  <Link
                    to={girisHedefi}
                    className="font-semibold text-marka-metin hover:text-marka-metin-hover "
                  >
                    Giriş yap
                  </Link>
                </p>
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
