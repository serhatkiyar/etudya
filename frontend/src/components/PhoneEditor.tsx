import { FormEvent, useContext, useEffect, useRef, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import type { ConfirmationResult } from "firebase/auth";

import { getErrorMessage } from "@/lib/errors";
import {
  clearFirebaseRecaptcha,
  confirmFirebaseSmsOtp,
  prewarmFirebasePhone,
  sendFirebaseSmsOtp,
} from "@/lib/firebasePhone";
import { useRequestPhoneOtp, useVerifyPhone } from "@/hooks/useProfile";
import {
  getPhoneConfig,
  verifyPhoneFirebase,
  type FirebaseWebConfig,
  type OtpKanali,
} from "@/api/users";
import { PlainButton } from "@/components/ui/PlainButton";
import {
  DIAL_COUNTRIES,
  OtpCodeField,
  PhoneNumberField,
} from "@/components/ui/FormFields";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

/**
 * İki fazlı telefon doğrulaması (Figma Essential Forms split telefon alanı +
 * 6 kutulu OTP girişi + NN/g şeffaflık/cooldown kuralları).
 */

const RESEND_COOLDOWN_SECONDS = 30;

function splitInitialPhone(raw: string): { dial: string; national: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { dial: "+90", national: "" };
  const compact = trimmed.replace(/[\s\-()]+/g, "");
  for (const c of DIAL_COUNTRIES) {
    if (compact.startsWith(c.dial)) {
      return { dial: c.dial, national: compact.slice(c.dial.length) };
    }
  }
  if (compact.startsWith("90") && compact.length >= 12) {
    return { dial: "+90", national: compact.slice(2) };
  }
  if (compact.startsWith("0") && compact.length >= 11) {
    return { dial: "+90", national: compact.slice(1) };
  }
  return { dial: "+90", national: trimmed };
}

function buildPhonePayload(dial: string, national: string): string {
  const digits = national.replace(/\D/g, "");
  if (!digits) return "";
  if (dial === "+90" && digits.startsWith("0")) {
    return `${dial}${digits.slice(1)}`;
  }
  return `${dial}${digits}`;
}

export function PhoneEditor({
  initialPhone,
  isAlreadyVerified = false,
  helperText = "Yalnızca hesap güvenliği ve ders bilgilendirmeleri için kullanılır.",
  onDone,
  autoFocus = true,
}: {
  initialPhone: string;
  isAlreadyVerified?: boolean;
  helperText?: string;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const queryClient = useContext(QueryClientContext);
  const setUser = useAuthStore((s) => s.setUser);
  const requestOtp = useRequestPhoneOtp();
  const verify = useVerifyPhone();

  const initialParts = splitInitialPhone(initialPhone);
  const initialCanonical = buildPhonePayload(
    initialParts.dial,
    initialParts.national
  );

  const [step, setStep] = useState<"phone" | "code">("phone");
  const [dialCode, setDialCode] = useState(initialParts.dial);
  const [nationalNumber, setNationalNumber] = useState(initialParts.national);
  const [masked, setMasked] = useState("");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [codeError, setCodeError] = useState<string | undefined>(undefined);
  const [kanal, setKanal] = useState<OtpKanali>("sms");
  const [cooldown, setCooldown] = useState(0);
  const [firebaseSending, setFirebaseSending] = useState(false);
  const [firebaseVerifying, setFirebaseVerifying] = useState(false);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const firebaseConfigRef = useRef<FirebaseWebConfig | null>(null);

  const currentCanonical = buildPhonePayload(dialCode, nationalNumber);
  const isSameVerified =
    isAlreadyVerified &&
    Boolean(initialCanonical) &&
    currentCanonical === initialCanonical;

  useEffect(() => {
    let cancelled = false;
    getPhoneConfig()
      .then((cfg) => {
        if (cancelled || !cfg.firebase) return;
        firebaseConfigRef.current = cfg.firebase;
        void prewarmFirebasePhone(cfg.firebase);
      })
      .catch(() => {
        // Ön-yükleme başarısızsa gönderim sırasında tekrar denenir.
      });

    return () => {
      cancelled = true;
      clearFirebaseRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const triggerFirebaseSms = async (phoneE164: string, phoneMasked: string) => {
    setFirebaseSending(true);
    try {
      let fbConfig = firebaseConfigRef.current;
      if (!fbConfig) {
        const cfg = await getPhoneConfig();
        fbConfig = cfg.firebase;
        firebaseConfigRef.current = fbConfig;
      }
      if (!fbConfig) {
        throw new Error("Firebase SMS yapılandırması bulunamadı.");
      }
      if (!recaptchaContainerRef.current) {
        throw new Error("Güvenlik doğrulama alanı hazırlanamadı.");
      }
      const confirmation = await sendFirebaseSmsOtp(
        fbConfig,
        phoneE164,
        recaptchaContainerRef.current
      );
      confirmationRef.current = confirmation;
      setMasked(phoneMasked);
      setKanal("firebase_sms");
      setStep("code");
      setCode("");
      setCodeError(undefined);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success("Doğrulama kodu SMS ile gönderildi.");
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : getErrorMessage(err, "SMS kodu gönderilemedi.");
      setFieldError(msg);
      toast.error(msg);
    } finally {
      setFirebaseSending(false);
    }
  };

  const sendCode = (istenen?: "whatsapp" | "sms") => {
    setFieldError(undefined);
    setCodeError(undefined);
    if (isSameVerified) {
      setFieldError("Bu numara zaten doğrulanmış. Değiştirmek için yeni bir numara gir.");
      return;
    }
    const payloadPhone = currentCanonical;
    if (payloadPhone.replace(/\D/g, "").length < 10) {
      setFieldError("Geçerli bir cep numarası gir.");
      return;
    }
    requestOtp.mutate(
      { phone: payloadPhone, channel: istenen },
      {
        onSuccess: (res) => {
          if (res.channel === "firebase_sms" && res.phone_e164) {
            void triggerFirebaseSms(res.phone_e164, res.phone_masked);
            return;
          }
          confirmationRef.current = null;
          setMasked(res.phone_masked);
          setKanal(res.channel);
          setStep("code");
          setCode("");
          setCooldown(RESEND_COOLDOWN_SECONDS);
          toast.success(
            res.channel === "whatsapp"
              ? "Doğrulama kodu WhatsApp'tan gönderildi."
              : "Doğrulama kodu SMS ile gönderildi."
          );
        },
        onError: (err) => {
          const msg = getErrorMessage(err, "Kod gönderilemedi.");
          setFieldError(msg);
          toast.error(msg);
        },
      }
    );
  };

  const submitCode = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (clean.length < 4) {
      setCodeError("6 haneli doğrulama kodunu gir.");
      return;
    }
    setCodeError(undefined);

    if (kanal === "firebase_sms") {
      if (!confirmationRef.current || !firebaseConfigRef.current) {
        const msg = "SMS oturumu bulunamadı. Kodu tekrar iste.";
        setCodeError(msg);
        toast.error(msg);
        return;
      }
      setFirebaseVerifying(true);
      try {
        const idToken = await confirmFirebaseSmsOtp(
          firebaseConfigRef.current,
          confirmationRef.current,
          clean
        );
        const updatedUser = await verifyPhoneFirebase(idToken);
        setUser(updatedUser);
        queryClient?.setQueryData(["me"], updatedUser);
        toast.success("Telefon numaran doğrulandı.");
        onDone?.();
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : getErrorMessage(err, "Doğrulama başarısız.");
        setCodeError(msg);
        toast.error(msg);
      } finally {
        setFirebaseVerifying(false);
      }
      return;
    }

    verify.mutate(clean, {
      onSuccess: () => {
        toast.success("Telefon numaran doğrulandı.");
        onDone?.();
      },
      onError: (err) => {
        const msg = getErrorMessage(err, "Doğrulama başarısız.");
        setCodeError(msg);
        toast.error(msg);
      },
    });
  };

  const handleVerifySubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitCode(code);
  };

  const isSending = requestOtp.isPending || firebaseSending;
  const isVerifying = verify.isPending || firebaseVerifying;

  return (
    <div>
      {/* Görünmez Firebase reCAPTCHA konteyneri (display:none OLMAMALI) */}
      <div ref={recaptchaContainerRef} />

      {step === "phone" ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            sendCode();
          }}
          className="max-w-md"
        >
          <PhoneNumberField
            label="Cep telefonu"
            dialCode={dialCode}
            onDialCodeChange={(d) => {
              setDialCode(d);
              setFieldError(undefined);
            }}
            nationalNumber={nationalNumber}
            onNationalNumberChange={(v) => {
              setNationalNumber(v);
              setFieldError(undefined);
            }}
            autoFocus={autoFocus}
            validated={isSameVerified}
            error={fieldError}
            helper={
              isSameVerified
                ? "Bu numara zaten doğrulanmış. Değiştirmek için yeni bir numara gir."
                : helperText
            }
          />
          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={isSending || isSameVerified}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSending ? "Gönderiliyor…" : "Kod gönder"}
            </button>
            {onDone && (
              <button
                type="button"
                onClick={onDone}
                className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium text-slate-500 underline underline-offset-2 transition hover:text-slate-700"
              >
                İptal
              </button>
            )}
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifySubmit} className="max-w-md">
          <p className="mb-3 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">{masked}</span>{" "}
            numarasına {kanal === "whatsapp" ? "WhatsApp'tan" : "SMS ile"}{" "}
            gönderilen 6 haneli kodu gir.
          </p>

          <OtpCodeField
            value={code}
            onChange={(val) => {
              setCode(val);
              if (codeError) setCodeError(undefined);
            }}
            onComplete={(completed) => {
              if (!isVerifying) void submitCode(completed);
            }}
            error={codeError}
            disabled={isVerifying}
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isVerifying || code.length < 4}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isVerifying ? "Doğrulanıyor…" : "Doğrula"}
            </button>
            <button
              type="button"
              onClick={() =>
                sendCode(kanal === "whatsapp" ? "whatsapp" : "sms")
              }
              disabled={isSending || cooldown > 0}
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-500 underline underline-offset-2 transition hover:text-slate-700 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
            >
              {cooldown > 0
                ? `Tekrar gönder (${cooldown} sn)`
                : "Kodu tekrar gönder"}
            </button>
            {kanal === "whatsapp" && (
              <PlainButton
                onClick={() => sendCode("sms")}
                disabled={isSending || cooldown > 0}
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-500 underline underline-offset-2 transition hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                SMS olarak al
              </PlainButton>
            )}
            <button
              type="button"
              onClick={() => {
                confirmationRef.current = null;
                setCodeError(undefined);
                setCooldown(0);
                setStep("phone");
              }}
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-500 underline underline-offset-2 transition hover:text-slate-700"
            >
              Numarayı değiştir
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
