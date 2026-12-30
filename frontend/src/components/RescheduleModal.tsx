import { FormEvent, useEffect, useState } from "react";
import { AxiosError } from "axios";
import {
  OutlinedInput,
  OutlinedSelect,
  RadioField,
} from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { DateStrip, buildDaysFromDates } from "@/components/booking/DateStrip";
import {
  ACIKLAMA,
  DUGME_SATIR_IKINCIL,
  ETIKET,
  KUCUK_ACIKLAMA,
} from "@/components/pano/stil";
import { useRescheduleBooking } from "@/hooks/useBookings";
import { useTutorSlots } from "@/hooks/useTutorSlots";
import {
  formatIstanbulRange,
  formatIstanbulTime,
  istanbulInputToIso,
  istanbulNow,
} from "@/lib/datetime";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import type { PartOfDay, SlotOut } from "@/types";

const TIME_SLOTS = [
  "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00",
  "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00",
];
const DURATIONS = [
  { label: "30 dk", value: 30 },
  { label: "1 saat", value: 60 },
  { label: "1.5 saat", value: 90 },
  { label: "2 saat", value: 120 },
];
const GUN_BOLUMLERI: { key: PartOfDay; label: string }[] = [
  { key: "night", label: "Gece" },
  { key: "morning", label: "Sabah" },
  { key: "afternoon", label: "Öğleden sonra" },
  { key: "evening", label: "Akşam" },
];

const SLOT_DUGME = `${DUGME_SATIR_IKINCIL.replace("disabled:opacity-60", "disabled:opacity-40")} w-full`;
const SLOT_SECILI = `${DUGME_SATIR_IKINCIL.replace("border-slate-200", "border-marka")
  .replace("bg-white", "bg-marka-soft")
  .replace("hover:border-slate-900", "")} w-full`;
const SLOT_DOLU = `${SLOT_DUGME} opacity-40 line-through`;

function gunEkle(gun: string, n: number): string {
  return new Date(Date.parse(`${gun}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function hesaplaSure(startIso?: string, endIso?: string): number {
  if (!startIso || !endIso) return 60;
  const dk = Math.round(
    (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000
  );
  return DURATIONS.some((d) => d.value === dk) ? dk : 60;
}

interface RescheduleModalProps {
  bookingId: number;
  tutorId?: number;
  currentStartAt?: string;
  currentEndAt?: string;
  onClose: () => void;
}

export function RescheduleModal({
  bookingId,
  tutorId,
  currentStartAt,
  currentEndAt,
  onClose,
}: RescheduleModalProps) {
  const bugun = istanbulNow().dateStr;
  const [duration, setDuration] = useState(() =>
    hesaplaSure(currentStartAt, currentEndAt)
  );
  // Gerçek müsaitlik akışı (`tutorId` verildiğinde)
  const [hafta, setHafta] = useState(0);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<SlotOut | null>(null);
  // Yedek manuel akış (`tutorId` verilmediyse)
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [errors, setErrors] = useState<{ date?: string; time?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const reschedule = useRescheduleBooking();

  const from = gunEkle(bugun, 7 * hafta);
  const slotlar = useTutorSlots(tutorId ?? 0, from, duration);
  const slotVerisi = slotlar.data;
  const gunler = slotVerisi?.days;
  const sonrakiHaftaVar =
    !!slotVerisi &&
    hafta < 1 &&
    Date.parse(`${gunEkle(bugun, 7 * (hafta + 1))}T00:00:00+03:00`) <
      Date.parse(slotVerisi.window_end);
  const haftadaBosVar = (gunler ?? []).some((g) => g.has_available);
  const seciliGun = gunler?.find((g) => g.date === selectedDate);

  useEffect(() => {
    if (!gunler || gunler.some((g) => g.date === selectedDate)) return;
    const ilk = gunler.find((g) => g.has_available) ?? gunler[0];
    setSelectedDate(ilk?.date ?? "");
  }, [gunler, selectedDate]);

  const maxDateStr = gunEkle(bugun, 13);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    let startAt: string;
    let endAt: string;

    if (tutorId) {
      if (!selectedSlot) {
        setSubmitError("Lütfen yeni bir tarih ve saat seç.");
        return;
      }
      startAt = selectedSlot.start_at;
      endAt = selectedSlot.end_at;
    } else {
      const nextErrors: { date?: string; time?: string } = {};
      if (!date) nextErrors.date = "Yeni bir tarih seç.";
      if (!time) nextErrors.time = "Başlangıç saati seç.";
      if (nextErrors.date || nextErrors.time) {
        setErrors(nextErrors);
        return;
      }
      startAt = istanbulInputToIso(`${date}T${time}`);
      if (new Date(startAt).getTime() <= Date.now()) {
        setErrors({ time: "Geçmiş bir saat seçemezsin." });
        return;
      }
      setErrors({});
      endAt = new Date(new Date(startAt).getTime() + duration * 60_000).toISOString();
    }

    reschedule.mutate(
      { id: bookingId, startAt, endAt },
      {
        onSuccess: () => {
          toast.success(
            "Ders talebi yeni saate taşındı; öğretmen onayı bekliyor."
          );
          onClose();
        },
        onError: (err) => {
          if (err instanceof AxiosError && err.response?.status === 409) {
            const msg = "Bu saat dolu, başka bir zaman seç.";
            setSubmitError(msg);
            setSelectedSlot(null);
            toast.error(msg);
            return;
          }
          if (err instanceof AxiosError && err.response?.status === 422) {
            const detail = err.response.data?.detail;
            const msg =
              typeof detail === "string" && detail.trim()
                ? detail
                : "Seçtiğin saat öğretmenin müsaitliği dışında.";
            setSubmitError(msg);
            toast.error(msg);
            return;
          }
          const msg = getErrorMessage(err, "Ertelenemedi.");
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
      ariaLabel="Ders talebini ertele"
      hideCloseButton
      panelClassName="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200"
    >
      <h3 className="text-lg font-bold text-slate-900">Ders Talebini Ertele</h3>
      <p className="mt-1 text-sm text-slate-500">
        Yeni saat öğretmenin onayına sunulur.
      </p>

      {currentStartAt && currentEndAt && (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
          <p className={KUCUK_ACIKLAMA}>Şu anki saat</p>
          <p className={`mt-0.5 ${ETIKET}`}>
            {formatIstanbulRange(currentStartAt, currentEndAt)} (TSİ)
          </p>
        </div>
      )}

      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <fieldset>
          <legend className="mb-2 text-xs font-medium text-slate-500">
            Ders süresi{" "}
            <span aria-hidden className="text-rose-500">
              *
            </span>
          </legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {DURATIONS.map((d) => (
              <RadioField
                key={d.value}
                name="reschedule-duration"
                value={d.value}
                checked={duration === d.value}
                onChange={() => {
                  setDuration(d.value);
                  setSelectedSlot(null);
                  if (submitError) setSubmitError(null);
                }}
                label={d.label}
                wrapperClassName="rounded-xl border border-slate-200 px-3 py-2.5 hover:border-slate-300"
              />
            ))}
          </div>
        </fieldset>

        {tutorId ? (
          slotlar.isLoading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-11 animate-pulse rounded-lg bg-slate-100"
                  />
                ))}
              </div>
            </div>
          ) : slotlar.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-center"
            >
              <p className={ACIKLAMA}>Öğretmenin müsait saatleri yüklenemedi.</p>
              <button
                type="button"
                onClick={() => void slotlar.refetch()}
                className={`mt-3 ${DUGME_SATIR_IKINCIL}`}
              >
                Tekrar dene
              </button>
            </div>
          ) : !slotVerisi?.has_availability ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-600">
              Öğretmenin önümüzdeki 14 günde müsait saati bulunmuyor.
            </p>
          ) : (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Yeni tarih
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={DUGME_SATIR_IKINCIL}
                      onClick={() => {
                        setHafta(hafta - 1);
                        setSelectedDate("");
                        setSelectedSlot(null);
                      }}
                      disabled={hafta === 0}
                      aria-label="Önceki hafta"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 19l-7-7 7-7"
                        />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className={DUGME_SATIR_IKINCIL}
                      onClick={() => {
                        setHafta(hafta + 1);
                        setSelectedDate("");
                        setSelectedSlot(null);
                      }}
                      disabled={!sonrakiHaftaVar}
                      aria-label="Sonraki hafta"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
                <DateStrip
                  value={selectedDate}
                  onChange={(gun) => {
                    setSelectedDate(gun);
                    setSelectedSlot(null);
                    setSubmitError(null);
                  }}
                  days={buildDaysFromDates(
                    slotVerisi.days.map((g) => g.date),
                    bugun
                  )}
                  hasAvailable={Object.fromEntries(
                    slotVerisi.days.map((g) => [g.date, g.has_available])
                  )}
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Müsait saatler
                </p>
                {!haftadaBosVar ? (
                  <div className="space-y-3">
                    <p className={ACIKLAMA}>
                      Bu hafta {duration} dakikalık boş saat yok.
                    </p>
                    {sonrakiHaftaVar && (
                      <button
                        type="button"
                        className={DUGME_SATIR_IKINCIL}
                        onClick={() => {
                          setHafta(hafta + 1);
                          setSelectedDate("");
                          setSelectedSlot(null);
                        }}
                      >
                        Sonraki haftaya bak
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {GUN_BOLUMLERI.map((bolum) => {
                      const liste = (seciliGun?.slots ?? []).filter(
                        (sl) => sl.part_of_day === bolum.key
                      );
                      if (liste.length === 0) return null;
                      return (
                        <div key={bolum.key}>
                          <p className={`mb-1.5 ${KUCUK_ACIKLAMA}`}>
                            {bolum.label}
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {liste.map((sl) => {
                              const saat = formatIstanbulTime(sl.start_at);
                              const dolu = sl.status === "busy";
                              const secili =
                                selectedSlot?.start_at === sl.start_at;
                              return (
                                <button
                                  key={sl.start_at}
                                  type="button"
                                  disabled={dolu}
                                  aria-pressed={dolu ? undefined : secili}
                                  aria-label={dolu ? `${saat} Dolu` : undefined}
                                  className={
                                    dolu
                                      ? SLOT_DOLU
                                      : secili
                                        ? SLOT_SECILI
                                        : SLOT_DUGME
                                  }
                                  onClick={() => {
                                    setSelectedSlot(sl);
                                    setSubmitError(null);
                                  }}
                                >
                                  {saat}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {(seciliGun?.slots ?? []).length === 0 && (
                      <p className={KUCUK_ACIKLAMA}>
                        Bu gün için boş saat yok. Başka bir gün seç.
                      </p>
                    )}
                  </div>
                )}
                <p className={`mt-2 ${KUCUK_ACIKLAMA}`}>
                  Saatler Türkiye saatiyle (TSİ).
                </p>
              </div>
            </>
          )
        ) : (
          <>
            <OutlinedInput
              label="Yeni tarih"
              type="date"
              required
              min={bugun}
              max={maxDateStr}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (errors.date)
                  setErrors((prev) => ({ ...prev, date: undefined }));
                if (submitError) setSubmitError(null);
              }}
              error={errors.date}
              helper="Bugün dahil önümüzdeki 14 gün içinden seçebilirsin."
            />

            <OutlinedSelect
              label="Başlangıç saati"
              required
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                if (errors.time)
                  setErrors((prev) => ({ ...prev, time: undefined }));
                if (submitError) setSubmitError(null);
              }}
              error={errors.time}
              helper="İstanbul saatine göre (TSİ)"
            >
              <option value="">Saat seç…</option>
              {TIME_SLOTS.map((t) => {
                const gecmis =
                  date === bugun &&
                  new Date(istanbulInputToIso(`${date}T${t}`)).getTime() <=
                    Date.now();
                return (
                  <option key={t} value={t} disabled={gecmis}>
                    {t}
                  </option>
                );
              })}
            </OutlinedSelect>
          </>
        )}

        {submitError && (
          <p role="alert" className="text-sm font-medium text-rose-600">
            {submitError}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={reschedule.isPending}
            className="min-h-[44px] rounded-lg bg-marka px-5 py-2 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:opacity-60"
          >
            {reschedule.isPending ? "Taşınıyor…" : "Ertele"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
