import { FormEvent, useEffect, useId, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { fetchMe, login, register, type RegisterRole } from "@/api/auth";
import { EgitmenMisinSatiri } from "@/components/EgitmenMisinSatiri";
import { OutlinedInput, PasswordField } from "@/components/ui/FormFields";
import {
  GirisAyirici,
  GoogleGirisDugmesi,
} from "@/components/GoogleGirisDugmesi";
import { getErrorMessage } from "@/lib/errors";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { currentConsentVersion } from "@/lib/legalContent";
import { roleHome } from "@/lib/roles";
import { ROUTES } from "@/lib/routes";
import { useAuthStore } from "@/store/authStore";

/**
 * Kayıt akışı — TEK KAYNAK.
 *
 * `/kayit` sayfası ile giriş penceresi (`AuthModal`) aynı formu ayrı ayrı
 * taşıyordu; akış üç adıma bölününce o kopya üç katına çıkardı ve iki yüzey
 * kaçınılmaz olarak ayrışırdı. Form artık burada, ikisi de bunu çağırıyor.
 *
 * ## Neden adımlara bölündü
 *
 * Tek ekranda altı etkileşim vardı: ad, soyad, e-posta, parola, rol sekmesi,
 * onay kutusu. Kullanıcının kendi ifadesiyle "ben bile girmek istemiyorum".
 * Superprof aynı yerde tek bir e-posta kutusu gösterip ad/soyadı sonraki
 * adıma, parolayı üçüncü adıma bırakıyor. İlk ekranın maliyeti düştükçe
 * başlama oranı artar; asıl kazanç, kullanıcının formu görüp vazgeçmemesi.
 *
 * Google ile gelenler bu adımların HİÇBİRİNİ görmez: ad, soyad ve e-posta
 * zaten sağlayıcıdan geliyor, parola hiç yok.
 *
 * ## Onay kutusu neden metne döndü
 *
 * KVKK aydınlatma yükümlülüğü getirir, "kutu işaretlet" demez. Kutu bir
 * etkileşim daha demekti ve rakiplerde karşılığı yok (Superprof: "Kaydolarak
 * kullanım koşullarımızı kabul etmiş olursunuz" — kutu yok). Onay KAYDI aynen
 * sürüyor: `consent_version` sunucuya gidiyor ve `user_consents`a yazılıyor,
 * yani ispat zinciri kopmuyor.
 */

type Adim = "eposta" | "isim" | "parola";

const ADIM_SIRASI: Adim[] = ["eposta", "isim", "parola"];

const ADIM_BILGISI: Record<Adim, { no: number; etiket: string }> = {
  eposta: { no: 1, etiket: "E-posta" },
  isim: { no: 2, etiket: "Ad Soyad" },
  parola: { no: 3, etiket: "Şifre" },
};

const EPOSTA_DESENI = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  /** Başlangıç rolü — modal `?role=` ile ön seçim yapabiliyor. */
  baslangicRolu?: RegisterRole;
  /** Modal için: kayıt bitince pencereyi kapat (üye bulunduğu sayfada kalır). */
  onSuccess?: () => void;
  /** 409 e-posta çakışmasında "Bu e-posta ile giriş yap" eylemi. */
  onGirisYap?: (email: string) => void;
  /** Modal içinde başlık ve "giriş yap" bağlantısı farklı render ediliyor. */
  girisBaglantisi: React.ReactNode;
}

export function KayitAkisi({
  baslangicRolu = "client",
  onSuccess,
  onGirisYap,
  girisBaglantisi,
}: Props) {
  const uid = useId();
  const emailId = `${uid}-email`;
  const firstNameId = `${uid}-first-name`;
  const lastNameId = `${uid}-last-name`;
  const passwordId = `${uid}-password`;

  const [adim, setAdim] = useState<Adim>("eposta");
  /* Rol kullanıcının geldiği yoldan belli olur ("Ders Ver" düğmesi
     `?role=tutor` gönderir, diğer her yol üye) — ama artık EKRANDA GÖRÜNÜR ve
     ilk adımda değiştirilebilir (kullanıcı kararı, 11 Eyl 2026).

     Ölçülen kusur: rol yalnız adresteydi. Birinci adımın başlığı "Eğitmen
     olarak kaydolun" diyordu, ikinci ve üçüncü adımda başlık "Üyelik"e
     dönüyordu — hem eğitmen hem üye akışında AYNI. Eğitmen adayı ikinci
     ekranda kendi rolünün adını değil BAŞKA BİR ROLÜN adını görüyordu
     ("Üye" bu sitede CLIENT'ın adıdır, `lib/roles`). Rol hesabın kalıcı bir
     özelliği ve sonradan değiştirilemiyor; yanlış kapıdan giren kullanıcının
     dönüş yolu yoktu.

     Hem pencere hem `/kayit` sayfası rolü aynı adres parametresinden
     okuduğu için değiştirme de tek yerde: parametreyi yaz, iki yüzey de
     kendiliğinden doğru rolü görür. */
  const role = baslangicRolu;
  const [searchParams, setSearchParams] = useSearchParams();
  const rolDegistir = (yeni: RegisterRole) => {
    const next = new URLSearchParams(searchParams);
    if (yeni === "tutor") next.set("role", "tutor");
    else next.delete("role");
    setSearchParams(next, { replace: true });
  };
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");

  const [emailError, setEmailError] = useState<string | null>(null);
  const [firstNameError, setFirstNameError] = useState<string | null>(null);
  const [lastNameError, setLastNameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setToken = useAuthStore((s) => s.setToken);
  const setUser = useAuthStore((s) => s.setUser);

  const mutation = useMutation({
    mutationFn: async () => {
      const temizEposta = email.trim();
      await register(role, {
        email: temizEposta,
        password,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        // KVKK ispat kaydı: onaylanan metinlerin sürümü sunucuya yazılır.
        consent_version: currentConsentVersion(),
      });
      const token = await login(temizEposta, password);
      setToken(token.access_token);
      const user = await fetchMe();
      setUser(user);
      queryClient.setQueryData(["me"], user);
      return user;
    },
    onSuccess: (user) => {
      if (role === "tutor") {
        // Eğitmen kaydı doğrudan ilan sihirbazına geçer; hedef adreste
        // `?modal=` olmadığı için modal çift `replace` yarışı olmadan kapanır.
        navigate(ROUTES.tutorOnboarding, { replace: true });
        return;
      }
      if (onSuccess) {
        // Modal içinde üye kaydı: pencere kapanır, üye bulunduğu sayfada
        // (eğitmen profili, kütüphane, filtreli arama) KALIR; bekleyen niyet
        // (`NiyetUygulayici` / `useBekleyenNiyet`) yerinde çalışır.
        onSuccess();
        return;
      }
      const git = guvenliDonusYolu(searchParams.get("git"));
      navigate(git ?? roleHome(user.role_id), { replace: true });
    },
    onError: (err) => {
      // E-posta çakışması ilk adımda YAKALANMIYOR, bilerek: "bu e-posta kayıtlı
      // mı" sorusunu public bir uçtan cevaplamak, hangi adreslerin sisteme
      // kayıtlı olduğunu herkese açardı (hesap sayımı). Bedeli, hatanın son
      // adımda görülmesi; kullanıcıyı boş yere üç adım geri göndermemek için
      // e-posta adımına dönüp mesajı doğrudan e-posta alanında gösteriyoruz.
      const durum = (err as { response?: { status?: number } })?.response?.status;
      if (durum === 409) {
        setEmailError(getErrorMessage(err, "Bu e-posta adresi zaten kayıtlı."));
        setAdim("eposta");
      }
    },
  });

  // 409 e-posta çakışmasıyla 1. adıma dönülünce odak doğrudan e-posta kutusuna gider.
  useEffect(() => {
    if (adim === "eposta" && emailError) {
      document.getElementById(emailId)?.focus();
    }
  }, [adim, emailError, emailId]);

  const ilerle = (e: FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;

    if (adim === "eposta") {
      const temiz = email.trim();
      if (!temiz) {
        setEmailError("Lütfen e-posta adresinizi girin.");
        document.getElementById(emailId)?.focus();
        return;
      }
      if (!EPOSTA_DESENI.test(temiz)) {
        setEmailError("Geçerli bir e-posta adresi girin.");
        document.getElementById(emailId)?.focus();
        return;
      }
      setEmailError(null);
      mutation.reset();
      setAdim("isim");
      return;
    }

    if (adim === "isim") {
      const ad = firstName.trim();
      const soyad = lastName.trim();
      const adHatasi = !ad
        ? "Lütfen adınızı girin."
        : ad.length > 75
          ? "Adınız en fazla 75 karakter olabilir."
          : null;
      const soyadHatasi = !soyad
        ? "Lütfen soyadınızı girin."
        : soyad.length > 75
          ? "Soyadınız en fazla 75 karakter olabilir."
          : null;
      setFirstNameError(adHatasi);
      setLastNameError(soyadHatasi);
      if (adHatasi) {
        document.getElementById(firstNameId)?.focus();
        return;
      }
      if (soyadHatasi) {
        document.getElementById(lastNameId)?.focus();
        return;
      }
      mutation.reset();
      setAdim("parola");
      return;
    }

    // adim === "parola"
    if (!password) {
      setPasswordError("Lütfen bir şifre belirleyin.");
      document.getElementById(passwordId)?.focus();
      return;
    }
    if (password.length < 8) {
      setPasswordError("Şifreniz en az 8 karakter olmalıdır.");
      document.getElementById(passwordId)?.focus();
      return;
    }
    if (password.length > 128) {
      setPasswordError("Şifreniz en fazla 128 karakter olabilir.");
      document.getElementById(passwordId)?.focus();
      return;
    }
    setPasswordError(null);
    mutation.mutate();
  };

  const geri = () => {
    const onceki = ADIM_SIRASI[ADIM_SIRASI.indexOf(adim) - 1];
    if (onceki) {
      setEmailError(null);
      setFirstNameError(null);
      setLastNameError(null);
      setPasswordError(null);
      mutation.reset();
      setAdim(onceki);
    }
  };

  const aktifAdim = ADIM_BILGISI[adim];
  const parolaGecerli = password.length >= 8;
  const epostaCakismasi =
    mutation.isError &&
    (mutation.error as { response?: { status?: number } })?.response?.status === 409;
  const gitParam = guvenliDonusYolu(searchParams.get("git"));

  return (
    <>
      <div className="flex items-center gap-2">
        {adim !== "eposta" && (
          <button
            type="button"
            onClick={geri}
            aria-label="Önceki adıma dön"
            className="-ml-1 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marka-focus"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        {/* Başlık HER ADIMDA rolü söyler. İlerlemeyi başlığın taşıması
            (adım 1'de rol, adım 2-3'te "Üyelik") bağlamı yok ediyordu; geri
            oku ve adım çubuğu hangi adımda olduğumuzu net gösterir. */}
        <h1 className="text-2xl font-bold text-slate-900">
          {role === "tutor" ? "Öğretmen kaydı" : "Üye kaydı"}
        </h1>
      </div>

      {/* NN/g Sistem Durumunun Görünürlüğü: kalan adımlar her ekranda görünür. */}
      <div className="mt-3">
        <p className="text-xs font-medium text-slate-500">
          Adım {aktifAdim.no} / 3 · {aktifAdim.etiket}
        </p>
        <div
          role="progressbar"
          aria-label="Kayıt ilerlemesi"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={aktifAdim.no}
          className="mt-1.5 grid grid-cols-3 gap-1.5"
        >
          {ADIM_SIRASI.map((s, idx) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-colors ${
                idx < aktifAdim.no ? "bg-marka" : "bg-slate-200"
              }`}
            />
          ))}
        </div>
      </div>

      {/* ROL METİN SATIRI YOK (kullanıcı kararı, 16 Eyl 2026): "Üye olarak
          kaydoluyorsun · Öğretmen olarak kaydol" kalktı. Öğretmen yolu formun
          ALTINDA, giriş penceresiyle aynı resimli "Öğretmen misin?" satırı. */}
      <form onSubmit={ilerle} noValidate className="mt-5 space-y-4">
        {adim === "eposta" && (
          <div>
            <OutlinedInput
              id={emailId}
              label="E-posta"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              error={emailError ?? undefined}
              placeholder="ornek@eposta.com"
            />
            {epostaCakismasi && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                {onGirisYap ? (
                  <button
                    type="button"
                    onClick={() => onGirisYap(email.trim())}
                    className="font-semibold text-marka-metin underline underline-offset-2 hover:text-marka-metin-hover"
                  >
                    Bu e-posta ile giriş yap
                  </button>
                ) : (
                  <Link
                    to={
                      gitParam
                        ? `/giris?git=${encodeURIComponent(gitParam)}`
                        : "/giris"
                    }
                    state={{ email: email.trim() }}
                    className="font-semibold text-marka-metin underline underline-offset-2 hover:text-marka-metin-hover"
                  >
                    Bu e-posta ile giriş yap
                  </Link>
                )}
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <Link
                  to={
                    gitParam
                      ? `${ROUTES.forgotPassword}?git=${encodeURIComponent(gitParam)}`
                      : ROUTES.forgotPassword
                  }
                  className="font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                >
                  Şifremi unuttum
                </Link>
              </div>
            )}
          </div>
        )}

        {adim === "isim" && (
          <div className="grid grid-cols-2 gap-3">
            <OutlinedInput
              id={firstNameId}
              label="Adınız"
              type="text"
              required
              autoFocus
              minLength={1}
              maxLength={75}
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                if (firstNameError) setFirstNameError(null);
              }}
              error={firstNameError ?? undefined}
            />
            <OutlinedInput
              id={lastNameId}
              label="Soyadınız"
              type="text"
              required
              minLength={1}
              maxLength={75}
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                if (lastNameError) setLastNameError(null);
              }}
              error={lastNameError ?? undefined}
            />
          </div>
        )}

        {adim === "parola" && (
          <div>
            <PasswordField
              id={passwordId}
              label="Şifre"
              required
              autoFocus
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              placeholder="••••••••"
              helper={parolaGecerli ? undefined : "En az 8 karakter"}
              error={passwordError ?? undefined}
              validated={!passwordError && parolaGecerli}
            />
            {!passwordError && parolaGecerli && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium leading-4 text-emerald-600">
                <svg
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-4 w-4 shrink-0 text-emerald-500"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>En az 8 karakter</span>
              </p>
            )}
          </div>
        )}

        {mutation.isError && !epostaCakismasi && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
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
            <span>{getErrorMessage(mutation.error, "Kayıt başarısız.")}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded-xl bg-marka py-3.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {adim === "eposta"
            ? "E-posta ile kaydol"
            : adim === "parola"
              ? mutation.isPending
                ? "Kaydediliyor..."
                : "Kayıt Ol"
              : "Devam et"}
        </button>
      </form>

      {adim === "eposta" && (
        <>
          <GirisAyirici />
          <GoogleGirisDugmesi
            mod="kayit"
            rol={role}
            onaySurumu={currentConsentVersion()}
          />
          <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
            Kaydolarak{" "}
            <Link
              to={ROUTES.terms}
              target="_blank"
              className="underline underline-offset-2 hover:text-slate-600"
            >
              kullanım koşullarımızı
            </Link>{" "}
            kabul etmiş olursun.
          </p>
        </>
      )}

      {girisBaglantisi}

      {/* Yalnız ÜYE kaydının ilk adımında: öğretmen yolunu açar. Öğretmen
          kaydına "Ders Ver" ya da bu satırdan gelinir; oradan geri dönüş
          giriş bağlantısı ve üst bar. */}
      {adim === "eposta" && role === "client" && (
        <EgitmenMisinSatiri onSec={() => rolDegistir("tutor")} />
      )}

      {adim === "eposta" && role === "tutor" && (
        <div className="mt-5 border-t border-slate-200 pt-4 text-center">
          <button
            type="button"
            onClick={() => rolDegistir("client")}
            className="rounded-lg px-2 py-1 text-sm font-medium text-slate-600 transition hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marka-focus"
          >
            Ders mi almak istiyorsun?{" "}
            <span className="font-semibold text-marka-metin hover:text-marka-metin-hover">
              Üye kaydına geç
            </span>
          </button>
        </div>
      )}
    </>
  );
}
