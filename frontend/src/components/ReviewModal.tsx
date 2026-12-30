import { FormEvent, KeyboardEvent, useRef, useState } from "react";
import { CheckboxField, OutlinedTextarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { AxiosError } from "axios";
import { useCreateReview, useUpdateReview } from "@/hooks/useReviews";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import type { ReviewOut, ReviewUpdate } from "@/types";

const YORUM_MAKS = 2000;
const EKSIK_PUAN_MESAJI = "Değerlendirmeni göndermek için tüm puanları seç.";

interface ReviewModalProps {
  bookingId: number;
  /** Verilirse düzenleme modu: öğrencinin bu öğretmene yazdığı tek kayıt. */
  existing?: ReviewOut;
  onClose: () => void;
  onReviewed: (bookingId: number) => void;
}

/** Dört puan da zorunlu (23 Eyl 2026); alt kriterler genel puandan otomatik
 *  doldurulmaz, her biri ayrı seçilir. */
const ALT_KRITERLER = [
  { alan: "clarity_rating", ad: "Netlik" },
  { alan: "motivation_rating", ad: "Motivasyon" },
  { alan: "preparation_rating", ad: "Hazırlık" },
] as const;

type AltKriter = (typeof ALT_KRITERLER)[number]["alan"];

export function ReviewModal({
  bookingId,
  existing,
  onClose,
  onReviewed,
}: ReviewModalProps) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [alt, setAlt] = useState<Record<AltKriter, number | null>>({
    clarity_rating: existing?.clarity_rating ?? null,
    motivation_rating: existing?.motivation_rating ?? null,
    preparation_rating: existing?.preparation_rating ?? null,
  });
  const [comment, setComment] = useState(existing?.comment_text ?? "");
  const [anonim, setAnonim] = useState(existing?.is_anonymous ?? false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const createReview = useCreateReview();
  const updateReview = useUpdateReview();
  const bekliyor = createReview.isPending || updateReview.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    // Eski (legacy) kayıtta boş gelen kriterler de burada yakalanır: dördü
    // seçilmeden ne oluşturma ne düzenleme gider (sunucu da reddeder).
    if (rating < 1 || ALT_KRITERLER.some(({ alan }) => alt[alan] == null)) {
      setRatingError(EKSIK_PUAN_MESAJI);
      toast.error(EKSIK_PUAN_MESAJI);
      return;
    }
    setRatingError(null);
    const icerik = {
      rating,
      ...(alt as Record<AltKriter, number>),
      comment_text: comment.trim() || null,
      is_anonymous: anonim,
    };
    if (existing) {
      // Yalnız gerçekten değişen alanlar gider: sunucu "Düzenlendi"yi içerik
      // değişikliğine bağlar, aynı metni yeniden göndermek (maskeleme/boşluk
      // farkı) tek başına anonimlik değişikliğini düzenleme gibi gösterirdi.
      const payload: ReviewUpdate = {};
      if (icerik.rating !== existing.rating) payload.rating = icerik.rating;
      for (const { alan } of ALT_KRITERLER) {
        if (icerik[alan] !== (existing[alan] ?? null)) payload[alan] = icerik[alan];
      }
      if (icerik.comment_text !== (existing.comment_text?.trim() || null)) {
        payload.comment_text = icerik.comment_text;
      }
      if (icerik.is_anonymous !== existing.is_anonymous) {
        payload.is_anonymous = icerik.is_anonymous;
      }
      if (Object.keys(payload).length === 0) {
        if (typeof toast.info === "function") {
          toast.info("Değişiklik yapılmadı.");
        }
        onClose();
        return;
      }
      updateReview.mutate(
        { reviewId: existing.id, payload },
        {
          onSuccess: () => {
            toast.success("Değerlendirmen güncellendi.");
            onClose();
          },
          onError: (err) => {
            const msg = getErrorMessage(err, "Değerlendirme güncellenemedi.");
            setSubmitError(msg);
            toast.error(msg);
          },
        }
      );
      return;
    }
    createReview.mutate(
      { booking_id: bookingId, ...icerik },
      {
        onSuccess: () => {
          toast.success("Değerlendirmen kaydedildi.");
          onReviewed(bookingId);
          onClose();
        },
        onError: (err) => {
          /* 409'un birden çok gerekçesi var (öğretmen zaten değerlendirilmiş,
             kartla ödenmemiş); metin sunucudan gelir. Hepsinde pencere
             kapanır: kullanıcı aynı formu tekrar gönderemez. */
          if (err instanceof AxiosError && err.response?.status === 409) {
            toast.error(getErrorMessage(err, "Bu ders değerlendirilemiyor."));
            onReviewed(bookingId);
            onClose();
            return;
          }
          const msg = getErrorMessage(err, "Değerlendirme kaydedilemedi.");
          setSubmitError(msg);
          toast.error(msg);
        },
      }
    );
  };

  const baslik = existing ? "Değerlendirmeni düzenle" : "Değerlendir";

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={baslik}
      hideCloseButton
      panelClassName="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200 "
    >
        <h3 className="text-lg font-bold text-slate-900 ">{baslik}</h3>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">
                Genel puan <span aria-hidden className="text-rose-500">*</span>
              </p>
              <span className="text-xs text-slate-500">1: Çok zayıf · 5: Mükemmel</span>
            </div>
            <YildizSecici
              ad="Genel puan"
              deger={rating}
              onChange={(v) => {
                setRating(v);
                if (ratingError) setRatingError(null);
              }}
              boyut="h-8 w-8"
            />
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4">
            {ALT_KRITERLER.map(({ alan, ad }) => (
              <div key={alan} className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-700">
                  {ad} <span aria-hidden className="text-rose-500">*</span>
                </span>
                <YildizSecici
                  ad={ad}
                  deger={alt[alan] ?? 0}
                  onChange={(v) => {
                    setAlt((o) => ({ ...o, [alan]: v }));
                    if (ratingError) setRatingError(null);
                  }}
                  boyut="h-6 w-6"
                />
              </div>
            ))}
          </div>

          {ratingError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {ratingError}
            </p>
          )}

          <OutlinedTextarea
            label="Yorum"
            rows={4}
            maxLength={YORUM_MAKS}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            helper={`Opsiyonel — ders deneyimini diğer öğrencilerle paylaşabilirsin (${comment.length}/${YORUM_MAKS}).`}
          />

          <CheckboxField
            name="is_anonymous"
            checked={anonim}
            onChange={(e) => setAnonim(e.target.checked)}
            label={<span className="font-medium text-slate-800">Anonim paylaş</span>}
            description="Adın ve fotoğrafın gösterilmez; “Anonim Öğrenci” olarak görünür."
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
              className="min-h-[44px] rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={bekliyor}
              className="min-h-[44px] rounded-lg bg-marka px-5 py-2 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:opacity-60"
            >
              {bekliyor ? "Kaydediliyor..." : existing ? "Kaydet" : "Gönder"}
            </button>
          </div>
        </form>
    </Modal>
  );
}

/** 1–5 yıldız girişi (klavye ok tuşları + 40px dokunma hedefi). */
function YildizSecici({
  ad,
  deger,
  onChange,
  boyut,
}: {
  ad: string;
  deger: number;
  onChange: (v: number) => void;
  boyut: string;
}) {
  const [hover, setHover] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const klavye = (i: number, e: KeyboardEvent<HTMLButtonElement>) => {
    let hedef: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") hedef = Math.min(5, i + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") hedef = Math.max(1, i - 1);
    else if (e.key === "Home") hedef = 1;
    else if (e.key === "End") hedef = 5;
    if (hedef === null) return;
    e.preventDefault();
    onChange(hedef);
    refs.current[hedef - 1]?.focus();
  };

  return (
    <div
      className="flex items-center gap-0.5"
      role="radiogroup"
      aria-label={ad}
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((i) => {
        const active = (hover || deger) >= i;
        const tabIndex = (deger > 0 ? deger === i : i === 1) ? 0 : -1;
        return (
          <button
            key={i}
            ref={(el) => {
              refs.current[i - 1] = el;
            }}
            type="button"
            role="radio"
            aria-checked={deger === i}
            tabIndex={tabIndex}
            onMouseEnter={() => setHover(i)}
            onClick={() => onChange(i)}
            onKeyDown={(e) => klavye(i, e)}
            aria-label={`${ad}: ${i} yıldız`}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marka/40"
          >
            <svg
              viewBox="0 0 20 20"
              className={`${boyut} transition ${active ? "text-amber-400" : "text-slate-300"}`}
              fill="currentColor"
            >
              <path d="M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9 4.7 17.6l1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
