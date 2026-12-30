import { FormEvent, useState } from "react";
import { OutlinedInput, OutlinedTextarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { AxiosError } from "axios";
import { useAskQuestion } from "@/hooks/useQa";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";

interface QuestionModalProps {
  bookingId: number;
  tutorName: string;
  remaining?: number;
  onClose: () => void;
}

export function QuestionModal({
  bookingId,
  tutorName,
  remaining,
  onClose,
}: QuestionModalProps) {
  const [subject, setSubject] = useState("");
  const [question, setQuestion] = useState("");
  const [questionError, setQuestionError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const ask = useAskQuestion();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!question.trim()) {
      setQuestionError("Lütfen sorunu yaz.");
      return;
    }
    setQuestionError(undefined);
    ask.mutate(
      {
        booking_id: bookingId,
        subject: subject.trim() || null,
        question: question.trim(),
      },
      {
        onSuccess: () => {
          toast.success("Sorun gönderildi.");
          onClose();
        },
        onError: (err) => {
          if (err instanceof AxiosError && err.response?.status === 403) {
            toast.warning("Bu öğretmene soru sorma süren dolmuş.");
            onClose();
            return;
          }
          const msg = getErrorMessage(err, "Soru gönderilemedi.");
          setSubmitError(msg);
          toast.error(msg);
        },
      }
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel="Soru sor"
      hideCloseButton
      panelClassName="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200 "
    >
        <h3 className="text-lg font-bold text-slate-900 ">
          Soru Sor
        </h3>
        <p className="mt-1 text-sm text-slate-500 ">
          {tutorName} öğretmenine bu dersle ilgili soru yöneltebilirsin.
          {typeof remaining === "number" && (
            <span className="font-medium text-marka-metin ">
              {" "}
              Kalan hakkın: {remaining}
            </span>
          )}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <OutlinedInput
            label="Konu"
            type="text"
            maxLength={150}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            helper="Opsiyonel — ör. Türev konusu"
          />
          <OutlinedTextarea
            label="Sorun"
            required
            rows={4}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              if (questionError) setQuestionError(undefined);
            }}
            error={questionError}
            helper="Anlamadığın noktayı veya takıldığın soruyu açıkça yaz."
          />
          {submitError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {submitError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200 "
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={ask.isPending}
              className="rounded-lg bg-marka px-4 py-2 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:opacity-60"
            >
              {ask.isPending ? "Gönderiliyor…" : "Gönder"}
            </button>
          </div>
        </form>
    </Modal>
  );
}
