import { FormEvent, useState } from "react";
import { Seo } from "@/components/Seo";
import { OutlinedInput } from "@/components/ui/FormFields";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { requestPasswordReset } from "@/api/auth";
import { getErrorMessage } from "@/lib/errors";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { ROUTES } from "@/lib/routes";

export default function ForgotPassword() {
  const [searchParams] = useSearchParams();
  const git = guvenliDonusYolu(searchParams.get("git"));
  const girisHedefi = git
    ? `${ROUTES.login}?git=${encodeURIComponent(git)}`
    : ROUTES.login;

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => requestPasswordReset(email.trim()),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError("Lütfen e-posta adresini gir.");
      document.getElementById("forgot-email")?.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Geçerli bir e-posta adresi gir.");
      document.getElementById("forgot-email")?.focus();
      return;
    }
    setEmailError(null);
    mutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 ">
      <Seo
        title="Şifremi unuttum"
        description="Etudya şifreni sıfırlamak için e-posta adresini gir."
        canonicalPath={ROUTES.forgotPassword}
        noindex
      />
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-100 ">
        <Link to="/" aria-label="Etudya ana sayfa" className="mb-6 inline-block">
          <img src="/logo.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
        </Link>

        <h1 className="text-2xl font-bold text-slate-900 ">
          Şifreni mi unuttun?
        </h1>
        <p className="mt-1 text-sm text-slate-500 ">
          E-posta adresini gir; sana bir sıfırlama bağlantısı gönderelim.
        </p>

        {mutation.isSuccess ? (
          <div className="mt-6 space-y-4">
            <div
              role="status"
              className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 "
            >
              Eğer bu e-posta ile kayıtlı bir hesabın varsa sıfırlama bağlantısı
              gönderdik. Gelen kutunu ve spam klasörünü kontrol et.
            </div>
            <Link
              to={girisHedefi}
              className="inline-block text-sm font-semibold text-marka-metin hover:text-marka-metin-hover "
            >
              ← Giriş ekranına dön
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <OutlinedInput
              id="forgot-email"
              label="E-posta"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              error={emailError ?? undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              placeholder="ornek@eposta.com"
            />

            {mutation.isError && (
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
                  {getErrorMessage(mutation.error, "Bağlantı gönderilemedi.")}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full rounded-xl bg-marka py-3.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mutation.isPending ? "Gönderiliyor..." : "Sıfırlama bağlantısı gönder"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-500 ">
          Şifreni hatırladın mı?{" "}
          <Link
            to={girisHedefi}
            className="font-semibold text-marka-metin hover:text-marka-metin-hover "
          >
            Giriş yap
          </Link>
        </p>
      </div>
    </div>
  );
}
