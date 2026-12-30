import { FormEvent, useEffect, useState } from "react";
import {
  CheckboxField,
  OutlinedInput,
  PasswordField,
} from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchMe, login, type RegisterRole } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { useKayitAcik } from "@/hooks/useKayitAcik";
import { ROUTES } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";
import { KayitAkisi } from "@/components/KayitAkisi";
import {
  GirisAyirici,
  GoogleGirisDugmesi,
} from "@/components/GoogleGirisDugmesi";
import { googleHataMetni } from "@/lib/googleHata";

export function AuthModal() {
  const [searchParams, setSearchParams] = useSearchParams();
  const modal = searchParams.get("modal"); // "login" | "register"
  const roleParam = searchParams.get("role") as RegisterRole | null;
  // Google akışı hata ile döndüğünde kullanıcıyı çıktığı pencereye geri
  // gönderiyor; toast kaybolabildiği için mesaj pencerenin içinde de
  // durmalı (tam sayfa gezinme yaşandı, bağlam kayboldu).
  const googleHatasi = googleHataMetni(searchParams.get("hata"));
  const kayitAcik = useKayitAcik();
  const isOpen = modal === "login" || modal === "register";
  const [onDoluEposta, setOnDoluEposta] = useState("");

  const close = () => {
    setOnDoluEposta("");
    const next = new URLSearchParams(searchParams);
    next.delete("modal");
    next.delete("role");
    // Google akışından hata ile dönüldüğünde `hata` parametresi eklenir;
    // temizlenmezse pencere kapatılıp yeniden açıldığında eski hata mesajı
    // hâlâ orada durur.
    next.delete("hata");
    setSearchParams(next, { replace: true });
  };

  // ESC, ortak `Modal`ın yığın farkında dinleyicisindedir. Burada ikinci bir
  // window dinleyicisi vardı: üstte başka bir pencere açıkken tek ESC ikisini
  // birden kapatıyordu.

  if (!isOpen) return null;

  // Kayıt bayrağı kapalıyken ?modal=register doğrudan URL'den açılsa bile
  // form yerine bilgilendirme gösterilir (asıl kilit backend'de, 403).
  if (modal === "register" && !kayitAcik) {
    return (
      <Modal
        open
        onClose={close}
        ariaLabel="Kayıt kapalı"
        hideCloseButton
        panelClassName="w-full max-w-md scale-100 overflow-hidden rounded-2xl bg-white p-8 shadow-2xl ring-1 ring-slate-100 animate-in zoom-in-95 duration-200 "
      >
        <h2 className="text-lg font-bold text-slate-900">Kayıtlar şu anda kapalı</h2>
        <p className="mt-2 text-sm text-slate-600">
          Yeni üye kaydı geçici olarak durduruldu. Mevcut hesabınız varsa giriş
          yapabilirsiniz.
        </p>
        <button
          type="button"
          onClick={() => {
            searchParams.set("modal", "login");
            searchParams.delete("role");
            setSearchParams(searchParams, { replace: true });
          }}
          className="mt-5 w-full rounded-xl bg-marka px-4 py-2.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover"
        >
          Giriş Yap
        </button>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={close}
      ariaLabel={modal === "login" ? "Giriş yap" : "Kayıt ol"}
      hideCloseButton
      mobilAltSeridiKoru
      // TELEFONDA TAM EKRAN, masaüstünde ortada pencere (kullanıcı kararı,
      // 9 Eyl 2026). Alttan açılan sheet biçimi telefonda kötü duruyordu:
      // klavye açılınca panel yarıya iniyor, arkadaki karartılmış sayfa
      // kullanıcının "hangi ekrandayım" hissini bozuyordu. Giriş bir ARA
      // İŞLEM değil, kendi başına bir ekrandır.
      //
      // `dvh` şart: `vh` mobil tarayıcılarda adres çubuğu gizliyken de aynı
      // değeri döndürür ve panel taşar.
      panelClassName="flex h-full w-full flex-col overflow-hidden bg-white sm:block sm:h-auto sm:max-w-md sm:scale-100 sm:rounded-2xl sm:shadow-2xl sm:ring-1 sm:ring-slate-100 sm:animate-in sm:zoom-in-95 sm:duration-200 "
    >
        <button
          type="button"
          onClick={close}
          className="absolute right-2 top-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marka-focus "
        >
          <span className="sr-only">Kapat</span>
          <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="flex-1 overflow-y-auto p-6 pt-16 sm:max-h-[90vh] sm:p-8">
          {modal === "login" ? (
            <LoginForm
              onSuccess={close}
              googleHatasi={googleHatasi}
              initialEmail={onDoluEposta}
            />
          ) : (
            <RegisterForm
              initialRole={roleParam || "client"}
              onSuccess={close}
              onGirisYap={(eposta) => {
                setOnDoluEposta(eposta);
                const next = new URLSearchParams(searchParams);
                next.set("modal", "login");
                next.delete("role");
                next.delete("hata");
                setSearchParams(next, { replace: true });
              }}
              googleHatasi={googleHatasi}
            />
          )}
        </div>
    </Modal>
  );
}

function LoginForm({
  onSuccess,
  googleHatasi,
  initialEmail = "",
}: {
  onSuccess: () => void;
  googleHatasi?: string | null;
  initialEmail?: string;
}) {
  const [email, setEmail] = useState(initialEmail);
  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [rememberMe, setRememberMe] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setToken = useAuthStore((s) => s.setToken);
  const setUser = useAuthStore((s) => s.setUser);
  const persistRemember = useAuthStore((s) => s.setRemember);

  const mutation = useMutation({
    mutationFn: async () => {
      const token = await login(email.trim(), password, rememberMe);
      persistRemember(rememberMe);
      setToken(token.access_token);
      const user = await fetchMe();
      setUser(user);
      queryClient.setQueryData(["me"], user);
      return user;
    },
    onSuccess: () => {
      // Modal kapanır, kullanıcı bulunduğu sayfada KALIR (mağaza/ürün/ödeme).
      // `/` zaten RootDispatcher olduğundan oradakiler otomatik workspace görür.
      // (Özel /giris sayfası kendi yönlendirmesini ayrıca yapar.)
      onSuccess();
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) next.email = "Lütfen e-posta adresini gir.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail))
      next.email = "Geçerli bir e-posta adresi gir.";
    if (!password) next.password = "Lütfen şifreni gir.";

    setFieldErrors(next);
    if (next.email) {
      document.getElementById("modal-login-email")?.focus();
      return;
    }
    if (next.password) {
      document.getElementById("modal-login-password")?.focus();
      return;
    }
    mutation.mutate();
  };

  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <>
      <h2 className="text-2xl font-bold text-slate-900 ">Giriş Yap</h2>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <OutlinedInput
          id="modal-login-email"
          label="E-posta"
          type="email"
          required
          autoFocus
          autoComplete="email"
          value={email}
          error={fieldErrors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email)
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
          }}
          placeholder="ornek@eposta.com"
        />

        <PasswordField
          id="modal-login-password"
          label="Şifre"
          required
          autoComplete="current-password"
          value={password}
          error={fieldErrors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password)
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }}
          placeholder="••••••••"
        />

        <div className="flex items-center justify-between gap-3">
          <CheckboxField
            label="Beni hatırla"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
          <button
            type="button"
            onClick={() => {
              // Modalı temiz kapatıp ?modal= gibi eski sorgu parametrelerini bırakmadan geç;
              // tarayıcı Geri düğmesiyle dönülebilmesi için geçmişe yeni giriş ekle.
              navigate({ pathname: ROUTES.forgotPassword, search: "" });
            }}
            className="text-sm font-medium text-marka-metin hover:text-marka-metin-hover "
          >
            Şifremi unuttum?
          </button>
        </div>

        {(mutation.isError || googleHatasi) && (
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
            <span>
              {mutation.isError
                ? getErrorMessage(mutation.error, "E-posta veya şifre hatalı.")
                : googleHatasi}
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded-xl bg-marka py-3.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {mutation.isPending ? "Giriş yapılıyor..." : "Giriş Yap"}
        </button>
      </form>

      <GirisAyirici />
      <GoogleGirisDugmesi mod="giris" hatirla={rememberMe} />

      <p className="mt-6 text-center text-sm text-slate-500 ">
        Hesabın yok mu?{" "}
        <button
          onClick={() => {
            searchParams.set("modal", "register");
            searchParams.delete("role");
            setSearchParams(searchParams, { replace: true });
          }}
          className="font-semibold text-marka-metin hover:text-marka-metin-hover "
        >
          Kayıt ol
        </button>
      </p>

      {/* ── ARZ TARAFININ KAPISI — buradan silinemez ──
          "Ders Ver" bağlantısı telefonda üst bardan kaldırıldı (mobil yeniden
          tasarımı, 9 Eyl 2026) ve öğretmen kaydına giden başka bir yol yok.
          Kaldırılırsa öğretmen hiç kaydolamaz; nöbetçi
          `__guards__/mobilAltSekmeler.test.tsx` bu kapıyı arar.

          ## Neden düz bir bağlantı DEĞİL (kullanıcı itirazı, 11 Eyl 2026)

          Önce "Kayıt ol" ile birebir aynı biçimdeydi: aynı marka rengi, aynı
          punto, aynı kalınlık, alt alta iki satır. İki AYRI KİTLEYE giden iki
          yol eşit ağırlıkta çizilince kullanıcı hangisinin kendisi olduğunu
          ancak cümleyi okuyarak anlıyordu; üstelik "Hesabın yok mu?" gibi bir
          bağlam cümlesi de yoktu, satır havada duruyordu.

          Uygulanan ayrım üç katmanlı:

            1. RENK — birincil yol (üye kaydı) markanın rengini TEK BAŞINA
               taşır; öğretmen yolu nötr (slate). Renk bu ekranda "asıl iş"i
               işaretler, iki yerde birden kullanılınca hiçbir şeyi işaretlemez.
            2. GEOMETRİ — saç teli çizgi + simge·başlık·alt başlık·ok satırı.
               Farklı bir biçim, "burası başka bir yere gidiyor" der. Kutu
               DEĞİL: bu ekranda ikinci bir kart, formla yarışırdı.
            3. DİL — "Ders vermek istiyorum" (kullanıcının ağzından bir istek)
               yerine "Öğretmen misin?" (kendi kitlesini adıyla çağıran bir
               soru). Soru formu kendi kendini eler: değilsen okumazsın.

          MASAÜSTÜNDE DE VAR (kullanıcı kararı, 16 Eyl 2026): önce yalnız
          telefonda çiziliyordu çünkü masaüstünde üst barda "Ders Ver" duruyor.
          Ama giriş penceresi açıkken üst bar arkada; pencerenin içinden
          öğretmen yoluna aynı resimli satırla gidilmesi iki yüzeyi eşitler. */}
    </>
  );
}

/**
 * Kayıt formu DÖRT ALANDIR — gerekçesi `pages/Register.tsx` başlığındadır.
 * Kayıt başarılıysa otomatik giriş yapılır; eğitmen ilan sihirbazına gider.
 */
/**
 * Penceredeki kayıt formu — akış `components/KayitAkisi.tsx` ile ORTAK.
 *
 * Form önce burada bir kopya olarak duruyordu. Akış üç adıma bölününce
 * (e-posta → ad/soyad → parola) kopya üç katına çıkacaktı ve iki yüzey
 * kaçınılmaz olarak ayrışırdı; sayfa bir adımı düzeltir, pencere eski hâlinde
 * kalırdı.
 */
function RegisterForm({
  initialRole,
  onSuccess,
  onGirisYap,
  googleHatasi,
}: {
  initialRole: RegisterRole;
  onSuccess: () => void;
  onGirisYap: (email: string) => void;
  googleHatasi?: string | null;
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  return (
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
        baslangicRolu={initialRole}
        onSuccess={onSuccess}
        onGirisYap={onGirisYap}
        girisBaglantisi={
          <p className="mt-6 text-center text-sm text-slate-500 ">
            Zaten hesabın var mı?{" "}
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.set("modal", "login");
                next.delete("role");
                next.delete("hata");
                setSearchParams(next, { replace: true });
              }}
              className="font-semibold text-marka-metin hover:text-marka-metin-hover "
            >
              Giriş yap
            </button>
          </p>
        }
      />
    </>
  );
}
