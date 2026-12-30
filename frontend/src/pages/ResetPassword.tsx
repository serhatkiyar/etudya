import { FormEvent, useEffect, useRef, useState } from "react";
import { Seo } from "@/components/Seo";
import { PasswordField } from "@/components/ui/FormFields";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { confirmPasswordReset } from "@/api/auth";
import { getErrorMessage } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirm?: string;
  }>({});
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const mutation = useMutation({
    mutationFn: () => confirmPasswordReset(token, password),
    onSuccess: () => {
      // Kısa bir başarı mesajından sonra girişe yönlendir.
      redirectTimerRef.current = setTimeout(
        () => navigate(ROUTES.login, { replace: true }),
        2500
      );
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: { password?: string; confirm?: string } = {};
    if (!password) next.password = "Lütfen yeni bir şifre belirle.";
    else if (password.length < 8) next.password = "Şifre en az 8 karakter olmalı.";
    else if (password.length > 128)
      next.password = "Şifre en fazla 128 karakter olabilir.";

    if (!confirm) next.confirm = "Lütfen şifreni tekrar gir.";
    else if (password !== confirm) next.confirm = "Şifreler eşleşmiyor.";

    setFieldErrors(next);
    if (next.password) {
      document.getElementById("reset-password")?.focus();
      return;
    }
    if (next.confirm) {
      document.getElementById("reset-confirm")?.focus();
      return;
    }
    mutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 ">
      <Seo
        title="Şifre yenile"
        description="Etudya hesabın için yeni bir şifre belirle."
        canonicalPath={ROUTES.resetPassword}
        noindex
      />
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-100 ">
        <Link to="/" aria-label="Etudya ana sayfa" className="mb-6 inline-block">
          <img src="/logo.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
        </Link>

        <h1 className="text-2xl font-bold text-slate-900 ">
          Yeni şifre belirle
        </h1>
        <p className="mt-1 text-sm text-slate-500 ">
          Hesabın için yeni bir şifre oluştur.
        </p>

        {!token ? (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 "
            >
              Bağlantı geçersiz. Lütfen şifre sıfırlama işlemini yeniden başlat.
            </div>
            <Link
              to={ROUTES.forgotPassword}
              className="inline-block text-sm font-semibold text-marka-metin hover:text-marka-metin-hover "
            >
              ← Sıfırlama bağlantısı iste
            </Link>
          </div>
        ) : mutation.isSuccess ? (
          <div className="mt-6 space-y-4">
            <div
              role="status"
              className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 "
            >
              {mutation.data?.detail ?? "Şifren güncellendi."} Giriş ekranına
              yönlendiriliyorsun…
            </div>
            <Link
              to={ROUTES.login}
              className="inline-block text-sm font-semibold text-marka-metin hover:text-marka-metin-hover "
            >
              Hemen giriş yap →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <PasswordField
              id="reset-password"
              label="Yeni şifre"
              required
              autoFocus
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              error={fieldErrors.password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password)
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder="En az 8 karakter"
            />

            <PasswordField
              id="reset-confirm"
              label="Yeni şifre (tekrar)"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={confirm}
              error={fieldErrors.confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (fieldErrors.confirm)
                  setFieldErrors((prev) => ({ ...prev, confirm: undefined }));
              }}
              placeholder="••••••••"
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
                  {getErrorMessage(
                    mutation.error,
                    "Şifre güncellenemedi. Bağlantının süresi dolmuş olabilir."
                  )}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full rounded-xl bg-marka py-3.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mutation.isPending ? "Güncelleniyor..." : "Şifreyi güncelle"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
