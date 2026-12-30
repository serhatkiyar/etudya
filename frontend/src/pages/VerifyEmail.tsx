import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  confirmEmailVerification,
  fetchMe,
  resendEmailVerification,
} from "@/api/auth";
import { Seo } from "@/components/Seo";
import { PlainButton } from "@/components/ui/PlainButton";
import { useAuthStore } from "@/store/authStore";
import { roleHome } from "@/lib/roles";
import { ROUTES } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";

type Status = "verifying" | "success" | "error";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const queryClient = useQueryClient();
  const authToken = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [status, setStatus] = useState<Status>("verifying");
  const [message, setMessage] = useState<string>("");
  const [cooldown, setCooldown] = useState(0);
  const [resendNotice, setResendNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const resendMutation = useMutation({
    mutationFn: resendEmailVerification,
    onSuccess: (res) => {
      setCooldown(60);
      setResendNotice({
        type: "success",
        text: res.detail ?? "Yeni doğrulama e-postası adresine gönderildi.",
      });
    },
    onError: (err) => {
      setResendNotice({
        type: "error",
        text: getErrorMessage(err, "Doğrulama e-postası gönderilemedi."),
      });
    },
  });

  useEffect(() => {
    if (ran.current) return; // StrictMode çift-çağrısını engelle
    ran.current = true;

    if (!token) {
      setStatus("error");
      setMessage("Doğrulama bağlantısı geçersiz.");
      return;
    }

    (async () => {
      try {
        const res = await confirmEmailVerification(token);
        setMessage(res.detail ?? "E-posta adresin doğrulandı.");
        setStatus("success");
        // Oturum açıksa kullanıcı bilgisini tazele ki doğrulama banner'ı kalksın.
        if (authToken) {
          try {
            const me = await fetchMe();
            setUser(me);
            queryClient.setQueryData(["me"], me);
          } catch {
            /* tazeleme başarısız olsa da doğrulama başarılı; yok say */
          }
        }
      } catch (err) {
        setStatus("error");
        setMessage(
          getErrorMessage(
            err,
            "Doğrulama bağlantısı geçersiz veya süresi dolmuş."
          )
        );
      }
    })();
  }, [token, authToken, setUser, queryClient]);

  // Soğuk sekmede hata ekranı: token varsa ama user henüz yüklenmediyse
  // "Panele dön" bağlantısının gerçek rol ana sayfasına gitmesi için kullanıcıyı çek.
  useEffect(() => {
    if (status !== "error" || !authToken || user) return;
    let cancelled = false;
    (async () => {
      try {
        const me = await fetchMe();
        if (cancelled) return;
        setUser(me);
        queryClient.setQueryData(["me"], me);
      } catch {
        /* kullanıcı bilgisi alınamazsa varsayılan fallback bağlantısı kullanılır */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, authToken, user, setUser, queryClient]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 ">
      <Seo
        title="E-posta doğrulama"
        description="Etudya e-posta doğrulama sayfası."
        canonicalPath={ROUTES.verifyEmail}
        noindex
      />
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-100 ">
        <Link to="/" aria-label="Etudya ana sayfa" className="mb-6 inline-block">
          <img src="/logo.svg" alt="" aria-hidden="true" className="h-7 w-auto" />
        </Link>

        {status === "verifying" && (
          <>
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-marka-line border-t-marka" />
            <h1 className="mt-4 text-xl font-bold text-slate-900 ">
              E-postan doğrulanıyor…
            </h1>
            <p className="mt-1 text-sm text-slate-500 ">
              Lütfen bekle.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 ">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
                className="h-6 w-6 text-emerald-600 "
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 ">
              E-postan doğrulandı
            </h1>
            <p className="mt-1 text-sm text-slate-500 ">
              {message}
            </p>
            <Link
              to={authToken ? roleHome(user?.role_id) : ROUTES.login}
              className="mt-6 inline-block rounded-lg bg-marka px-5 py-2.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover"
            >
              {authToken ? "Panele git" : "Giriş yap"}
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 ">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
                className="h-6 w-6 text-red-600 "
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 ">
              Doğrulanamadı
            </h1>
            <p className="mt-1 text-sm text-slate-500 ">
              {message}
            </p>
            <p className="mt-4 text-sm text-slate-500 ">
              {authToken
                ? "Aşağıdan yeni bir doğrulama e-postası isteyebilir veya paneline dönebilirsin."
                : "Giriş yaptıktan sonra panelindeki banner'dan yeni bir doğrulama bağlantısı isteyebilirsin."}
            </p>

            {authToken && (
              <div className="mt-5 space-y-2.5">
                <PlainButton
                  type="button"
                  onClick={() => {
                    setResendNotice(null);
                    resendMutation.mutate();
                  }}
                  disabled={resendMutation.isPending || cooldown > 0}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {resendMutation.isPending
                    ? "Gönderiliyor…"
                    : cooldown > 0
                      ? `Yeni doğrulama e-postası gönder (${cooldown}s)`
                      : "Yeni doğrulama e-postası gönder"}
                </PlainButton>

                {resendNotice && (
                  <p
                    role={resendNotice.type === "error" ? "alert" : "status"}
                    className={
                      resendNotice.type === "success"
                        ? "rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700"
                        : "rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                    }
                  >
                    {resendNotice.text}
                  </p>
                )}
              </div>
            )}

            <Link
              to={authToken ? roleHome(user?.role_id) : ROUTES.login}
              className="mt-4 inline-block rounded-lg bg-marka px-5 py-2.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover"
            >
              {authToken ? "Panele dön" : "Giriş yap"}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
