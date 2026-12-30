import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CancelModal } from "@/components/CancelModal";
import { useBooking, useBookingAction } from "@/hooks/useBookings";
import { useTeklifiGeriCek } from "@/hooks/useDersTeklifi";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { formatIstanbulRange } from "@/lib/datetime";
import { formatTRY } from "@/lib/money";
import { toast } from "@/store/toastStore";
import { getErrorDetail, getErrorMessage } from "@/lib/errors";
import { ROUTES } from "@/lib/routes";
import { ADSIZ_UYE } from "@/lib/roles";
import { ReservationStatusBadge } from "@/components/reservation/ReservationStatusBadge";
import { DERS_ANAHTARI } from "@/lib/bookingStatus";
import { BookingStatus, ROLE_IDS, type BookingCardMetadata } from "@/types";

interface BookingActionCardProps {
  meta: BookingCardMetadata;
}

export function BookingActionCard({ meta }: BookingActionCardProps) {
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { data: liveBooking, isLoading: bookingLoading } = useBooking(meta.booking_id);
  const isTutor = user?.role_id === ROLE_IDS.TUTOR;

  const currentStatus = liveBooking?.status ?? meta.status;
  const isPending = currentStatus === BookingStatus.PENDING;
  const offeredByTutor = !!liveBooking?.offered_by_tutor;

  // Yanıt hakkı yalnız karşı taraftadır ve `liveBooking` yüklenmeden düğme yakılmaz
  // (öğretmenin kendi teklifinde anlık "Onayla/Reddet" yanıp sönmesini önler).
  const yanitVeren =
    !bookingLoading &&
    isPending &&
    ((isTutor && !offeredByTutor) || (!isTutor && offeredByTutor));
  const canWithdraw =
    !bookingLoading &&
    isTutor &&
    isPending &&
    offeredByTutor &&
    !liveBooking?.payment;
  const canStudentCancel =
    !bookingLoading && !isTutor && isPending && !offeredByTutor;

  const accept = useBookingAction("accept");
  const reject = useBookingAction("reject");
  const geriCek = useTeklifiGeriCek();
  const [acted, setActed] = useState(false);
  const [redOnayi, setRedOnayi] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  const durum = DERS_ANAHTARI[currentStatus] ?? "BEKLIYOR";
  const startAt = liveBooking?.start_at ?? meta.start_at;
  const endAt = liveBooking?.end_at ?? meta.end_at;
  const price = liveBooking?.price ?? meta.price;
  const mode = liveBooking?.mode ?? meta.mode;
  const notes = liveBooking?.notes ?? meta.notes;
  const counterpartName = isTutor
    ? liveBooking?.client_name ?? meta.client_name ?? ADSIZ_UYE
    : liveBooking?.tutor_name ?? "Öğretmen";

  const handleAccept = () => {
    setActed(true);
    accept.mutate(meta.booking_id, {
      onSuccess: () => {
        toast.success(
          offeredByTutor
            ? "Ders teklifini kabul ettin."
            : "Ders isteğini kabul ettin."
        );
      },
      onError: (err) => {
        setActed(false);
        toast.error(getErrorMessage(err, "Onaylama işlemi başarısız."));
      },
    });
  };

  const handleReject = () => {
    setActed(true);
    reject.mutate(meta.booking_id, {
      onSuccess: () => {
        setRedOnayi(false);
        toast.success(
          offeredByTutor
            ? "Ders teklifini reddettin."
            : "Ders isteğini reddettin."
        );
      },
      onError: (err) => {
        setActed(false);
        toast.error(getErrorMessage(err, "Reddetme işlemi başarısız."));
      },
    });
  };

  const handleWithdraw = () => {
    setActed(true);
    geriCek.mutate(meta.booking_id, {
      onSuccess: () => toast.success("Teklifini geri çektin."),
      onError: (err) => {
        setActed(false);
        toast.error(getErrorDetail(err, "Teklif geri çekilemedi."));
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-slate-100">
      {/* Üst bant: gradient */}
      <div className="h-1.5 bg-gradient-to-r from-marka via-dikkat to-marka-hover" />

      <div className="p-4">
        {/* Başlık + Durum */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-marka-line text-base">
              📚
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {offeredByTutor ? "Ders Teklifi" : "Ders Talebi"}
              </p>
              {meta.client_name && (
                <p className="text-xs text-slate-500">{meta.client_name}</p>
              )}
            </div>
          </div>
          <ReservationStatusBadge durum={durum} />
        </div>

        {/* Detaylar */}
        <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4 shrink-0 text-slate-400"
              aria-hidden
            >
              <path
                fillRule="evenodd"
                d="M5.75 2a.75.75 0 0 1 .75.75V4h7V2.75a.75.75 0 0 1 1.5 0V4h.25A2.75 2.75 0 0 1 18 6.75v8.5A2.75 2.75 0 0 1 15.25 18H4.75A2.75 2.75 0 0 1 2 15.25v-8.5A2.75 2.75 0 0 1 4.75 4H5V2.75A2.75 2.75 0 0 1 5.75 2Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{formatIstanbulRange(startAt, endAt)} (TSİ)</span>
          </div>

          {price && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 shrink-0 text-slate-400"
                aria-hidden
              >
                <path
                  fillRule="evenodd"
                  d="M1 4a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4Zm12 4a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM4 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm13-1a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="font-semibold text-slate-900">
                {formatTRY(price)}
              </span>
            </div>
          )}

          {mode && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4 shrink-0 text-slate-400"
                aria-hidden
              >
                <path d="M13 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM18 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM14 15a4 4 0 0 0-8 0v3h8v-3ZM6 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />
              </svg>
              <span>
                {mode === "ONLINE" ? "Online Ders" : "Yüz Yüze Ders"}
              </span>
            </div>
          )}

          {notes && (
            <div className="flex items-start gap-2 text-sm text-slate-500">
              <svg
                viewBox="0 0 20 20"
                fill="currentColor"
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                aria-hidden
              >
                <path
                  fillRule="evenodd"
                  d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v11.75A2.75 2.75 0 0 0 16.75 18h-12A2.75 2.75 0 0 1 2 15.25V3.5Zm3.75 7a.75.75 0 0 0 0 1.5h4.5a.75.75 0 0 0 0-1.5h-4.5Zm0-4a.75.75 0 0 0 0 1.5h4.5a.75.75 0 0 0 0-1.5h-4.5Z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="line-clamp-2 italic">&ldquo;{notes}&rdquo;</span>
            </div>
          )}
        </div>

        {/* Karşı tarafın yanıtı: Onayla / iki adımlı Reddet */}
        {yanitVeren && !acted && (
          redOnayi ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-slate-600">
                {offeredByTutor
                  ? "Teklifi reddetmek geri alınamaz."
                  : "Ders isteğini reddetmek geri alınamaz."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRedOnayi(false)}
                  disabled={reject.isPending}
                  className="min-h-[40px] flex-1 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={reject.isPending}
                  className="min-h-[40px] flex-1 rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:pointer-events-none disabled:opacity-50"
                >
                  {reject.isPending ? "Reddediliyor…" : "Evet, reddet"}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setRedOnayi(true)}
                disabled={reject.isPending || accept.isPending}
                className="min-h-[40px] flex-1 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 hover:text-slate-900 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              >
                Reddet
              </button>
              <button
                type="button"
                onClick={handleAccept}
                disabled={accept.isPending || reject.isPending}
                className="min-h-[40px] flex-1 rounded-xl bg-marka px-4 py-2 text-sm font-semibold text-marka-fg shadow-sm transition hover:bg-marka-hover active:scale-95 disabled:pointer-events-none disabled:opacity-50"
              >
                {offeredByTutor ? "Teklifi kabul et" : "Onayla"}
              </button>
            </div>
          )
        )}

        {/* Öğretmenin kendi teklifi: Geri çek */}
        {canWithdraw && !acted && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handleWithdraw}
              disabled={geriCek.isPending}
              className="min-h-[40px] flex-1 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
            >
              {geriCek.isPending ? "Geri çekiliyor…" : "Teklifi geri çek"}
            </button>
          </div>
        )}

        {/* Öğrencinin kendi talebi: CancelModal üzerinden güvenli iptal */}
        {canStudentCancel && !acted && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setShowCancel(true)}
              className="min-h-[40px] flex-1 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-red-600 shadow-sm ring-1 ring-inset ring-red-200 transition hover:bg-red-50 active:scale-95"
            >
              Talebi İptal Et
            </button>
          </div>
        )}

        {/* Eylem yapıldı, bekliyor */}
        {isPending && acted && (
          <div className="mt-4 flex justify-center rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            {accept.isPending || reject.isPending || geriCek.isPending
              ? "İşleniyor…"
              : accept.isSuccess
                ? offeredByTutor
                  ? "Ders teklifi kabul edildi ✓"
                  : "Ders talebi onaylandı ✓"
                : reject.isSuccess
                  ? offeredByTutor
                    ? "Ders teklifi reddedildi"
                    : "Ders talebi reddedildi"
                  : geriCek.isSuccess
                    ? "Teklif geri çekildi"
                    : "İşlem tamamlandı"}
          </div>
        )}

        {/* Detay linki */}
        <button
          type="button"
          onClick={() => navigate(ROUTES.lesson(meta.booking_id))}
          className="mt-2 flex min-h-[36px] w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-medium text-marka-soft-fg transition hover:bg-marka-soft"
        >
          Detayları gör
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5"
            aria-hidden
          >
            <path
              fillRule="evenodd"
              d="M5 10a.75.75 0 0 1 .75-.75h6.638L10.23 7.29a.75.75 0 1 1 1.04-1.08l3.5 3.25a.75.75 0 0 1 0 1.08l-3.5 3.25a.75.75 0 1 1-1.04-1.08l2.158-1.96H5.75A.75.75 0 0 1 5 10Z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      </div>

      {showCancel && (
        <CancelModal
          bookingId={meta.booking_id}
          counterpartName={counterpartName}
          booking={liveBooking}
          rol="CLIENT"
          onClose={() => setShowCancel(false)}
        />
      )}
    </div>
  );
}
