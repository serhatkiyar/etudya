import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { fetchMe, refreshSession } from "@/api/auth";
import { girisAdresi } from "@/lib/girisAdresi";
import { GOOGLE_GENEL_HATA, googleHataMetni } from "@/lib/googleHata";
import { guvenliDonusYolu } from "@/lib/guvenliDonus";
import { roleHome } from "@/lib/roles";
import { ROUTES } from "@/lib/routes";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

/**
 * Google akışının dönüş sayfası.
 *
 * Sunucu buraya `?durum=<kod>&git=<yol>&mod=<giris|kayit>` ile yönlendirir ve
 * yanıtta yalnız refresh çerezini yazar. Access token URL'de TAŞINMAZ (tarayıcı
 * geçmişine, `Referer`a ve ara sunucu loglarına yazılırdı); oturum burada
 * `POST /auth/refresh` ile tamamlanır.
 *
 * Hata durumunda toast yetmez: kullanıcı bir modaldan çıkmış ve bağlamını
 * kaybetmiş olabilir. O yüzden çıktığı yere, giriş penceresi yeniden açık
 * biçimde dönülür.
 */



export default function GoogleDonus() {
  const [params] = useSearchParams();
  const durum = params.get("durum");
  const git = guvenliDonusYolu(params.get("git"));
  const mod = params.get("mod");
  const rol = params.get("rol") === "tutor" ? "tutor" : undefined;

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setToken = useAuthStore((s) => s.setToken);
  const setUser = useAuthStore((s) => s.setUser);

  const [mesaj, setMesaj] = useState<string | null>(null);
  // StrictMode geliştirmede effect'i iki kez çalıştırır; refresh token
  // ROTASYONLU olduğu için ikinci çağrı ilkinin token'ını geçersiz kılar.
  const calisti = useRef(false);

  useEffect(() => {
    if (calisti.current) return;
    calisti.current = true;

    if (durum !== "ok") {
      const metin = googleHataMetni(durum) ?? GOOGLE_GENEL_HATA;
      setMesaj(metin);
      toast.error(metin);
      const pencere = mod === "kayit" ? "register" : "login";
      const modalRol = pencere === "register" ? rol : undefined;
      if (git) {
        const qIdx = git.indexOf("?");
        const yol = qIdx === -1 ? git : git.slice(0, qIdx);
        const mevcutParams = new URLSearchParams(
          qIdx === -1 ? "" : git.slice(qIdx + 1)
        );
        if (yol === ROUTES.login || yol === ROUTES.register) {
          // Bağımsız /giris veya /kayit sayfasından gelindiyse üstüne AuthModal
          // açmadan doğrudan hata parametresiyle o sayfaya dön.
          if (yol === ROUTES.register && rol === "tutor") {
            mevcutParams.set("role", "tutor");
          }
          if (durum) {
            mevcutParams.set("hata", durum);
          }
          const qs = mevcutParams.toString();
          navigate(qs ? `${yol}?${qs}` : yol, { replace: true });
        } else {
          // Kullanıcıyı çıktığı yere, giriş/kayıt penceresi açık ve mevcut
          // sorgu parametreleri korunmuş biçimde geri götür.
          const temelArama = girisAdresi(mevcutParams, pencere, modalRol);
          const hedefParams = new URLSearchParams(temelArama.slice(1));
          if (durum) {
            hedefParams.set("hata", durum);
          }
          navigate(`${yol}?${hedefParams.toString()}`, { replace: true });
        }
      } else {
        const hedefYol = mod === "kayit" ? ROUTES.register : ROUTES.login;
        const hedefParams = new URLSearchParams();
        if (mod === "kayit" && rol === "tutor") {
          hedefParams.set("role", "tutor");
        }
        if (durum) {
          hedefParams.set("hata", durum);
        }
        const qs = hedefParams.toString();
        navigate(qs ? `${hedefYol}?${qs}` : hedefYol, { replace: true });
      }
      return;
    }

    (async () => {
      try {
        const token = await refreshSession();
        setToken(token.access_token);
        const kullanici = await fetchMe();
        setUser(kullanici);
        queryClient.setQueryData(["me"], kullanici);
        navigate(git ?? roleHome(kullanici.role_id), { replace: true });
      } catch {
        setMesaj(GOOGLE_GENEL_HATA);
        toast.error(GOOGLE_GENEL_HATA);
        navigate(ROUTES.login, { replace: true });
      }
    })();
  }, [durum, git, mod, rol, navigate, queryClient, setToken, setUser]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-100">
        <p className="text-sm text-slate-600">
          {mesaj ?? "Girişin tamamlanıyor..."}
        </p>
      </div>
    </div>
  );
}
