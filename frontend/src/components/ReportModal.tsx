import { FormEvent, useState } from "react";
import { OutlinedSelect, OutlinedTextarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useCreateReport } from "@/hooks/useReports";
import { ReportReason } from "@/types";
import { toast } from "@/store/toastStore";
import { AxiosError } from "axios";
import { getErrorDetail, getErrorMessage } from "@/lib/errors";

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  [ReportReason.SPAM]: "Spam / istenmeyen içerik",
  [ReportReason.HARASSMENT]: "Taciz / hakaret",
  [ReportReason.INAPPROPRIATE]: "Uygunsuz içerik",
  [ReportReason.CONTACT_INFO]: "Platform dışına yönlendirme",
  [ReportReason.SCAM]: "Dolandırıcılık",
  [ReportReason.OTHER]: "Diğer",
};

export function ReportModal({
  targetType,
  targetId,
  targetLabel,
  varsayilanNeden,
  onClose,
}: {
  targetType: string;
  targetId: number;
  targetLabel?: string;
  /** Açılışta seçili gelecek neden (ör. dış bağlantı uyarısından → SCAM). */
  varsayilanNeden?: ReportReason;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>(
    varsayilanNeden ?? ReportReason.INAPPROPRIATE
  );
  const [description, setDescription] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const mutation = useCreateReport();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    mutation.mutate(
      {
        target_type: targetType,
        target_id: targetId,
        reason,
        description: description.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success("Şikayetin alındı; ekibimiz inceleyecek.");
          onClose();
        },
        // 409 (zaten açık şikâyet) sunucu metniyle gösterilir; genel "çakışma"
        // metni kullanıcıya şikâyetin zaten incelendiğini söylemez.
        onError: (err) => {
          const msg =
            err instanceof AxiosError && err.response?.status === 409
              ? getErrorDetail(err, "Şikayet gönderilemedi.")
              : getErrorMessage(err, "Şikayet gönderilemedi.");
          setSubmitError(msg);
          toast.error(msg);
        },
      }
    );
  };

  return (
    <Modal open onClose={onClose} title="Şikayet et" description={targetLabel}>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <OutlinedSelect
            label="Neden"
            required
            value={reason}
            onChange={(e) => {
              setReason(e.target.value as ReportReason);
              if (submitError) setSubmitError(null);
            }}
            helper="Ekibimizin doğru incelemesi için en uygun kategoriyi seç."
          >
            {Object.values(ReportReason).map((r) => (
              <option key={r} value={r}>
                {REPORT_REASON_LABEL[r]}
              </option>
            ))}
          </OutlinedSelect>

          <OutlinedTextarea
            label="Açıklama"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (submitError) setSubmitError(null);
            }}
            rows={3}
            maxLength={2000}
            helper="Opsiyonel — ne olduğunu kısaca anlatabilirsin."
          />

          {submitError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {submitError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 "
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mutation.isPending ? "Gönderiliyor…" : "Şikayet et"}
            </button>
          </div>
        </form>
    </Modal>
  );
}
