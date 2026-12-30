import { FormEvent, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PublicShell } from "@/components/PublicShell";
import { MapPicker } from "@/components/MapPicker";
import { Seo } from "@/components/Seo";
import {
  OutlinedInput,
  OutlinedTextarea,
  PasswordField,
  PhoneNumberField,
} from "@/components/ui/FormFields";
import { registerLibrary } from "@/api/libraries";
import { fetchMe } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { roleHome } from "@/lib/roles";
import { ROUTES } from "@/lib/routes";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";

type ValidatedFieldKey =
  | "name"
  | "phone"
  | "first_name"
  | "last_name"
  | "email"
  | "password";

const FIELD_ORDER: readonly ValidatedFieldKey[] = [
  "name",
  "phone",
  "first_name",
  "last_name",
  "email",
  "password",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildPhonePayload(dial: string, national: string): string | null {
  const digits = national.replace(/\D/g, "");
  if (!digits) return null;
  const full =
    dial === "+90" && digits.startsWith("0")
      ? `${dial}${digits.slice(1)}`
      : `${dial}${digits}`;
  return full.slice(0, 30);
}

/**
 * Self-servis "Kütüphaneni listele" kaydı. Operatör hesabı + temel kütüphane bilgisi
 * gönderilir → kütüphane PENDING (onay bekler) oluşur ve oturum açılır (auto-login).
 * Profilin gerisi (saat/foto/olanak/konum) onay sürecinde operatör panelinden tamamlanır.
 */
export default function LibraryRegister() {
  const uid = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setToken = useAuthStore((s) => s.setToken);
  const setUser = useAuthStore((s) => s.setUser);

  const [form, setForm] = useState({
    name: "",
    city: "",
    district: "",
    description: "",
    first_name: "",
    last_name: "",
    email: "",
    password: "",
  });
  const [phoneDial, setPhoneDial] = useState("+90");
  const [phoneNational, setPhoneNational] = useState("");
  const [errors, setErrors] = useState<Partial<Record<ValidatedFieldKey, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<ValidatedFieldKey, boolean>>>({});

  // Konum ayrı tutulur (sayısal + MapPicker callback'i ile set edilir).
  const [loc, setLoc] = useState<{ lat: number | null; lng: number | null; text: string }>({
    lat: null,
    lng: null,
    text: "",
  });

  const fieldIds: Record<ValidatedFieldKey, string> = {
    name: `${uid}-name`,
    phone: `${uid}-phone`,
    first_name: `${uid}-first-name`,
    last_name: `${uid}-last-name`,
    email: `${uid}-email`,
    password: `${uid}-password`,
  };

  const validateField = (
    key: ValidatedFieldKey,
    overrides?: Partial<typeof form> & { phoneNational?: string }
  ): string | undefined => {
    const vName = overrides?.name ?? form.name;
    const vPhone = overrides?.phoneNational ?? phoneNational;
    const vFirst = overrides?.first_name ?? form.first_name;
    const vLast = overrides?.last_name ?? form.last_name;
    const vEmail = overrides?.email ?? form.email;
    const vPassword = overrides?.password ?? form.password;

    switch (key) {
      case "name": {
        const trimmed = vName.trim();
        if (!trimmed) return "Kütüphane veya etüt merkezi adını girin.";
        if (trimmed.length < 2) return "Ad en az 2 karakter olmalı.";
        return undefined;
      }
      case "phone": {
        const digits = vPhone.replace(/\D/g, "");
        if (digits.length > 0 && digits.length < 7) {
          return "Geçerli bir telefon numarası girin.";
        }
        return undefined;
      }
      case "first_name":
        return vFirst.trim() ? undefined : "Adınızı girin.";
      case "last_name":
        return vLast.trim() ? undefined : "Soyadınızı girin.";
      case "email": {
        const trimmed = vEmail.trim();
        if (!trimmed) return "E-posta adresinizi girin.";
        if (!EMAIL_RE.test(trimmed)) return "Geçerli bir e-posta adresi girin.";
        return undefined;
      }
      case "password": {
        if (!vPassword) return "Şifre belirleyin.";
        if (vPassword.length < 8) return "Şifre en az 8 karakter olmalı.";
        return undefined;
      }
    }
  };

  const handleFieldBlur = (key: ValidatedFieldKey) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const err = validateField(key);
    setErrors((prev) => {
      if (prev[key] === err) return prev;
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const updateErrorIfActive = (
    key: ValidatedFieldKey,
    overrides?: Partial<typeof form> & { phoneNational?: string }
  ) => {
    if (!touched[key] && !errors[key]) return;
    const err = validateField(key, overrides);
    setErrors((prev) => {
      if (prev[key] === err) return prev;
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const setField = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    const val = e.target.value;
    setForm((f) => ({ ...f, [k]: val }));
    if (
      k === "name" ||
      k === "first_name" ||
      k === "last_name" ||
      k === "email" ||
      k === "password"
    ) {
      updateErrorIfActive(k, { [k]: val });
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const token = await registerLibrary({
        email: form.email.trim(),
        password: form.password,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        name: form.name.trim(),
        phone: buildPhonePayload(phoneDial, phoneNational),
        city: form.city.trim() || null,
        district: form.district.trim() || null,
        description: form.description.trim() || null,
        location_lat: loc.lat,
        location_lng: loc.lng,
        location_text: loc.text.trim() || null,
      });
      setToken(token.access_token);
      const user = await fetchMe();
      setUser(user);
      queryClient.setQueryData(["me"], user);
      return user;
    },
    onSuccess: (user) => {
      toast.success("Başvurun alındı! Onay sürecinde profilini tamamlayabilirsin.");
      navigate(roleHome(user.role_id), { replace: true });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const nextErrors: Partial<Record<ValidatedFieldKey, string>> = {};
    const nextTouched: Partial<Record<ValidatedFieldKey, boolean>> = { ...touched };

    for (const key of FIELD_ORDER) {
      nextTouched[key] = true;
      const err = validateField(key);
      if (err) nextErrors[key] = err;
    }

    setTouched(nextTouched);
    setErrors(nextErrors);

    const firstInvalid = FIELD_ORDER.find((key) => Boolean(nextErrors[key]));
    if (firstInvalid) {
      const el = document.getElementById(fieldIds[firstInvalid]);
      if (el) {
        el.scrollIntoView?.({ behavior: "smooth", block: "center" });
        el.focus();
      }
      return;
    }

    mutation.mutate();
  };

  const locationLabelId = `${uid}-konum-label`;

  return (
    <PublicShell>
      <Seo
        title="Kütüphaneni Listele"
        description="Çalışma kütüphaneni / etüt merkezini platforma ekle: öğrencilere görün, deneme oturumları ve çalışma alanı rezervasyonu sun."
      />
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-slate-900 ">
            Kütüphaneni listele
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500 ">
            Çalışma mekânını platforma ekle; bölgendeki öğrencilere görün, deneme
            oturumları ve çalışma alanı rezervasyonu sun. Başvurun{" "}
            <strong>admin onayından</strong> sonra yayına girer.
          </p>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="mt-8 space-y-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8"
        >
          {/* Mekân bilgisi */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-bold uppercase tracking-wide text-slate-400">
              Mekân Bilgisi
            </legend>

            <OutlinedInput
              id={fieldIds.name}
              label="Kütüphane / etüt merkezi adı"
              required
              type="text"
              autoComplete="organization"
              minLength={2}
              maxLength={200}
              value={form.name}
              onChange={setField("name")}
              onBlur={() => handleFieldBlur("name")}
              placeholder="Örn. Etudya Çalışma Salonu"
              error={errors.name}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <OutlinedInput
                id={`${uid}-city`}
                label="İl"
                type="text"
                autoComplete="address-level1"
                maxLength={100}
                value={form.city}
                onChange={setField("city")}
                placeholder="Örn. Adana"
              />
              <OutlinedInput
                id={`${uid}-district`}
                label="İlçe"
                type="text"
                autoComplete="address-level2"
                maxLength={100}
                value={form.district}
                onChange={setField("district")}
                placeholder="Örn. Seyhan"
              />
            </div>

            <div
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  handleFieldBlur("phone");
                }
              }}
            >
              <PhoneNumberField
                id={fieldIds.phone}
                label="Telefon"
                dialCode={phoneDial}
                onDialCodeChange={setPhoneDial}
                nationalNumber={phoneNational}
                onNationalNumberChange={(val) => {
                  setPhoneNational(val);
                  updateErrorIfActive("phone", { phoneNational: val });
                }}
                helper="Öğrencilerin ulaşması için (opsiyonel)."
                error={errors.phone}
              />
            </div>

            <OutlinedTextarea
              id={`${uid}-description`}
              label="Kısa tanıtım"
              rows={3}
              maxLength={5000}
              value={form.description}
              onChange={setField("description")}
              helper="Konseptin, öne çıkan özelliklerin (opsiyonel)."
            />

            <div role="group" aria-labelledby={locationLabelId}>
              <span
                id={locationLabelId}
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Konum
              </span>
              <div className="h-64 overflow-hidden rounded-xl ring-1 ring-slate-200 [&_.map-picker-root]:h-full">
                <MapPicker
                  initialLat={loc.lat}
                  initialLng={loc.lng}
                  onLocationSelect={(lat, lng, address) =>
                    setLoc((p) => ({ lat, lng, text: address ?? p.text }))
                  }
                />
              </div>
              {loc.lat != null && loc.lng != null ? (
                <p className="mt-1.5 text-xs font-medium text-emerald-600 ">
                  ✓ Konum işaretlendi{loc.text ? ` · ${loc.text}` : ""}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  Haritada arayıp tam noktanı işaretle; haritada bulunman ve yol tarifi için önemli.
                </p>
              )}
            </div>
          </fieldset>

          {/* Operatör hesabı */}
          <fieldset className="space-y-4 border-t border-slate-200 pt-6 ">
            <legend className="text-sm font-bold uppercase tracking-wide text-slate-400">
              Yönetici Hesabın
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <OutlinedInput
                id={fieldIds.first_name}
                label="Ad"
                required
                type="text"
                autoComplete="given-name"
                maxLength={75}
                value={form.first_name}
                onChange={setField("first_name")}
                onBlur={() => handleFieldBlur("first_name")}
                error={errors.first_name}
              />
              <OutlinedInput
                id={fieldIds.last_name}
                label="Soyad"
                required
                type="text"
                autoComplete="family-name"
                maxLength={75}
                value={form.last_name}
                onChange={setField("last_name")}
                onBlur={() => handleFieldBlur("last_name")}
                error={errors.last_name}
              />
            </div>

            <OutlinedInput
              id={fieldIds.email}
              label="E-posta"
              required
              type="email"
              autoComplete="email"
              maxLength={255}
              value={form.email}
              onChange={setField("email")}
              onBlur={() => handleFieldBlur("email")}
              error={errors.email}
            />

            <PasswordField
              id={fieldIds.password}
              label="Şifre"
              required
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={form.password}
              onChange={setField("password")}
              onBlur={() => handleFieldBlur("password")}
              helper="En az 8 karakter"
              error={errors.password}
              validated={!errors.password && form.password.length >= 8}
            />
          </fieldset>

          {mutation.isError && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 "
            >
              {getErrorMessage(mutation.error, "Kayıt başarısız.")}
            </p>
          )}

          <p className="text-center text-xs leading-relaxed text-slate-500">
            Başvuruyu göndererek{" "}
            <Link
              to={ROUTES.terms}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
            >
              Kullanım Koşulları
            </Link>{" "}
            ve{" "}
            <Link
              to={ROUTES.privacy}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
            >
              Gizlilik Politikası
            </Link>{" "}
            kapsamındaki KVKK bilgilendirmesini kabul etmiş olursun.
          </p>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="min-h-[48px] w-full rounded-xl bg-marka px-4 py-3 text-sm font-semibold text-marka-fg shadow-sm transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {mutation.isPending ? "Gönderiliyor…" : "Başvuruyu gönder"}
          </button>

          <p className="text-center text-xs text-slate-400 ">
            Zaten hesabın var mı?{" "}
            <Link to={ROUTES.login} className="font-semibold text-marka-metin hover:underline ">
              Giriş yap
            </Link>
          </p>
        </form>
      </div>
    </PublicShell>
  );
}
