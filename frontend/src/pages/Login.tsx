import { FormEvent, useState } from "react";
import { Seo } from "@/components/Seo";
import {
  CheckboxField,
  OutlinedInput,
  PasswordField,
} from "@/components/ui/FormFields";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchMe, login } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { roleHome } from "@/lib/roles";
import { googleHataMetni } from "@/lib/googleHata";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { ROUTES } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";
import {
  GirisAyirici,
  GoogleGirisDugmesi,
} from "@/components/GoogleGirisDugmesi";

export default function Login() {
  const location = useLocation();
  const routeState = location.state as {
    registered?: boolean;
    email?: string;
  } | null;
  const justRegistered = routeState?.registered;
  const [email, setEmail] = useState(routeState?.email ?? "");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const git = guvenliDonusYolu(searchParams.get("git"));
  const gitQuery = git ? `?git=${encodeURIComponent(git)}` : "";
  const googleHatasi = googleHataMetni(searchParams.get("hata"));
  const [rememberMe, setRememberMe] = useState(true);
  const queryClient = useQueryClient();
  const setToken = useAuthStore((s) => s.setToken);
  const setUser = useAuthStore((s) => s.setUser);
  const persistRemember = useAuthStore((s) => s.setRemember);

  const mutation = useMutation({
    mutationFn: async () => {
      // Tercih iki yere birden gider: sunucuya (refresh çerezinin ömrü) ve
      // yerele (access token'ın local mi session storage'da mı duracağı).
      const token = await login(email.trim(), password, rememberMe);
      persistRemember(rememberMe);
      setToken(token.access_token);
      const user = await fetchMe();
      setUser(user);
      queryClient.setQueryData(["me"], user);
      return user;
    },
    onSuccess: (user) => {
      /*
       * Korumalı bir sayfadan yönlendirildiyse ORAYA döner (ÜK-10).
       * `guvenliDonusYolu` ZORUNLU: ham `git` değerini doğrudan `navigate`e
       * vermek açık yönlendirme (open redirect) olurdu — `//evil.example`
       * gibi bir değer kullanıcıyı siteden dışarı atardı.
       */
      const hedef = guvenliDonusYolu(new URLSearchParams(location.search).get("git"));
      navigate(hedef ?? roleHome(user.role_id), { replace: true });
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
      document.getElementById("login-email")?.focus();
      return;
    }
    if (next.password) {
      document.getElementById("login-password")?.focus();
      return;
    }
    mutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 ">
      <Seo
        title="Giriş yap"
        description="Etudya hesabına giriş yap."
        canonicalPath={ROUTES.login}
        noindex
      />
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-100 ">
        <Link to="/" aria-label="Etudya ana sayfa" className="mb-6 inline-block">
          <img src="/logo.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
        </Link>

        <h1 className="text-2xl font-bold text-slate-900 ">Giriş Yap</h1>

        {justRegistered && (
          <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 ">
            Kayıt başarılı. Şimdi giriş yapabilirsin.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <OutlinedInput
            id="login-email"
            label="E-posta"
            type="email"
            required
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
            id="login-password"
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
            <Link
              to={`${ROUTES.forgotPassword}${gitQuery}`}
              className="text-sm font-medium text-marka-metin hover:text-marka-metin-hover "
            >
              Şifremi unuttum?
            </Link>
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
                  ? getErrorMessage(
                      mutation.error,
                      "E-posta veya şifre hatalı."
                    )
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
        {/* "Beni hatırla" tercihi Google akışına da taşınır: refresh çerezinin
            ömrünü sunucu, access token'ın nerede duracağını yerel bayrak
            belirliyor ve ikisi de düğmeye basıldığı anda sabitleniyor. */}
        <GoogleGirisDugmesi mod="giris" hatirla={rememberMe} />

        <p className="mt-6 text-center text-sm text-slate-500 ">
          Hesabın yok mu?{" "}
          <Link
            to={`${ROUTES.register}${gitQuery}`}
            className="font-semibold text-marka-metin hover:text-marka-metin-hover "
          >
            Kayıt ol
          </Link>
        </p>
      </div>
    </div>
  );
}
