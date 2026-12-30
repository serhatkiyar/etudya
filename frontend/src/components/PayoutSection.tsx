import { FormEvent, useState } from "react";
import { OutlinedInput, PhoneNumberField } from "@/components/ui/FormFields";
import { useMyPayout, useSubmitPayout } from "@/hooks/usePayout";
import { IYZICO_ACIK } from "@/lib/ozellikBayraklari";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import type { PayoutStatus } from "@/types";

const sectionLabelCls =
  "text-xs font-semibold uppercase tracking-wide text-slate-400 ";

function buildPhonePayload(dial: string, national: string): string | null {
  const digits = national.replace(/\D/g, "");
  if (!digits) return null;
  if (dial === "+90" && digits.startsWith("0")) {
    return `${dial}${digits.slice(1)}`;
  }
  return `${dial}${digits}`;
}

const STATUS_META: Record<PayoutStatus, { label: string; cls: string }> = {
  NONE: {
    label: "Bilgi yok",
    cls: "bg-slate-100 text-slate-600 ",
  },
  PENDING: {
    label: "Doğrulama bekleniyor",
    cls: "bg-amber-50 text-amber-700 ",
  },
  ACTIVE: {
    label: "Doğrulandı ✓",
    cls: "bg-emerald-50 text-emerald-700 ",
  },
  REJECTED: {
    label: "Reddedildi",
    cls: "bg-rose-50 text-rose-700 ",
  },
};

export function PayoutSection() {
  const { data: payout, isLoading, isError, refetch } = useMyPayout();
  const submit = useSubmitPayout();

  const status: PayoutStatus = payout?.payout_status ?? "NONE";
  const isActive = status === "ACTIVE";

  // ACTIVE'de varsayılan kapalı (özet göster), aksi halde form açık.
  const [editing, setEditing] = useState(false);
  const showForm = editing || (!isActive && status !== "PENDING");

  const [iban, setIban] = useState("");
  const [tckn, setTckn] = useState("");
  const [gsmDial, setGsmDial] = useState("+90");
  const [gsmNational, setGsmNational] = useState("");
  const [consent, setConsent] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const ibanClean = iban.replace(/\s+/g, "").toUpperCase();
    if (!/^TR\d{24}$/.test(ibanClean)) {
      toast.error("Geçerli bir TR IBAN girin (TR + 24 hane).");
      return;
    }
    if (!/^\d{11}$/.test(tckn.trim())) {
      toast.error("TCKN 11 haneli rakam olmalı.");
      return;
    }
    if (!consent) {
      toast.error("Devam etmek için bilgilendirmeyi onaylayın.");
      return;
    }
    submit.mutate(
      {
        iban: ibanClean,
        tckn: tckn.trim(),
        gsm: buildPhonePayload(gsmDial, gsmNational),
      },
      {
        onSuccess: () => {
          toast.success("Ödeme bilgilerin alındı.");
          setEditing(false);
          setTckn("");
          setConsent(false);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Kaydedilemedi.")),
      }
    );
  };

  const meta = STATUS_META[status];

  return (
    <div className="rounded-2xl bg-white px-6 py-5 shadow-sm ring-1 ring-slate-100 ">
      <div className="flex items-center justify-between">
        <span className={sectionLabelCls}>Ödeme Bilgileri</span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.cls}`}>
          {meta.label}
        </span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-500 ">
        {IYZICO_ACIK ? (
          <>
            Ders ücretlerin <strong>iyzico üzerinden doğrudan IBAN'ına</strong> yatar;
            platformda para tutulmaz. Kimlik doğrulamasını iyzico yapar.
          </>
        ) : (
          <>
            Ders hakedişlerin doğrulama sonrası <strong>kayıtlı IBAN'ına banka havalesiyle</strong>{" "}
            aktarılır. IBAN ve kimlik bilgilerin yalnız ödeme işlemleri için güvenle saklanır.
          </>
        )}
      </p>

      {isLoading ? (
        <div className="mt-4 h-12 animate-pulse rounded-xl bg-slate-100 " />
      ) : isError ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center"
        >
          <p className="text-sm text-slate-600">Ödeme bilgilerin yüklenemedi.</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Tekrar dene
          </button>
        </div>
      ) : (
        <div className="mt-4">
          {/* Özet (ACTIVE / PENDING) */}
          {!showForm && (
            <div className="space-y-2">
              {payout?.iban_masked && (
                <p className="font-mono text-sm text-slate-700 ">
                  {payout.iban_masked}
                </p>
              )}
              {isActive && (
                <p className="text-xs text-emerald-600 ">
                  Kimliğin doğrulandı; ödemeler bu IBAN'a yatacak.
                </p>
              )}
              {status === "PENDING" && (
                <p className="text-xs text-amber-600 ">
                  Bilgilerin doğrulama sürecinde. Sonuç gelince burada görünecek.
                </p>
              )}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-marka-soft-fg transition hover:bg-marka-soft "
              >
                {isActive ? "IBAN'ı değiştir" : "Bilgileri güncelle"}
              </button>
            </div>
          )}

          {/* Form */}
          {showForm && (
            <form onSubmit={handleSubmit} className="space-y-3">
              <OutlinedInput
                label="IBAN"
                value={iban}
                onChange={(e) => setIban(e.target.value)}
                className="font-mono"
                placeholder="TR00 0000 0000 0000 0000 0000 00"
                autoComplete="off"
              />
              <OutlinedInput
                label="T.C. Kimlik No"
                value={tckn}
                onChange={(e) => setTckn(e.target.value.replace(/\D/g, ""))}
                maxLength={11}
                inputMode="numeric"
                placeholder="11 haneli"
                autoComplete="off"
              />
              <PhoneNumberField
                label="Telefon (opsiyonel)"
                dialCode={gsmDial}
                onDialCodeChange={setGsmDial}
                nationalNumber={gsmNational}
                onNationalNumberChange={setGsmNational}
              />

              <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-500 ">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-marka-metin focus:ring-marka-focus accent-marka"
                />
                <span>
                  {IYZICO_ACIK ? (
                    <>
                      IBAN ve TCKN bilgimin, ödeme aracılığı ve kimlik doğrulama amacıyla
                      <strong> iyzico</strong>'ya aktarılmasını onaylıyorum. TCKN'm platformda
                      saklanmaz; yalnız son 4 hanesi tutulur.
                    </>
                  ) : (
                    <>
                      IBAN ve TCKN bilgimin, ders hakedişlerimin banka havalesiyle aktarılması ve
                      kimlik doğrulama amacıyla işlenmesini onaylıyorum.
                    </>
                  )}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-1">
                {editing && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-xl px-4 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 "
                  >
                    İptal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submit.isPending}
                  className="rounded-xl bg-marka px-5 py-2 text-sm font-semibold text-marka-fg shadow-sm transition hover:bg-marka-hover active:scale-95 disabled:opacity-50"
                >
                  {submit.isPending ? "Gönderiliyor…" : "Kaydet & Doğrula"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
