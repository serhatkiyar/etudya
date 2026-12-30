import { FormEvent, useId, useRef, useState } from "react";
import { OutlinedInput, RadioField } from "@/components/ui/FormFields";
import {
  useAddEducation,
  useDeleteEducation,
  useMyEducations,
  useUpdateEducation,
  useUploadEducationDocument,
} from "@/hooks/useEducations";
import { getErrorMessage } from "@/lib/errors";
import { toast } from "@/store/toastStore";
import type { DocumentType, Education, EducationCreate } from "@/types";

const saveBtn =
  "rounded-xl bg-marka px-5 py-2 text-sm font-semibold text-marka-fg shadow-sm transition hover:bg-marka-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-50";

const cancelBtn =
  "rounded-xl px-4 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 ";

const labelCls =
  "text-xs font-semibold uppercase tracking-wide text-slate-400 ";

function subtitle(edu: Education): string | null {
  const parts = [edu.degree, edu.field_of_study].filter(Boolean) as string[];
  return parts.length ? parts.join(" · ") : null;
}

function yearRange(edu: Education): string | null {
  const { start_year, end_year } = edu;
  if (start_year && end_year) return `${start_year} – ${end_year}`;
  if (start_year) return `${start_year} – Devam`;
  if (end_year) return `${end_year}`;
  return null;
}

const CapIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    className="h-5 w-5"
    aria-hidden
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m0-6l6.16-3.42A12 12 0 0 1 12 21a12 12 0 0 1-6.16-10.42L12 14z"
    />
  </svg>
);

/* ─── Form (add + edit) ──────────────────────────────────── */

const DOC_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: "DIPLOMA", label: "Diploma" },
  { value: "DENKLIK", label: "Denklik Belgesi (yurt dışı)" },
  { value: "OGRENCI_BELGESI", label: "Öğrenci Belgesi" },
];

type EducationFieldKey = "school" | "endYear" | "tckn";

const EDUCATION_FIELD_ORDER: readonly EducationFieldKey[] = [
  "school",
  "endYear",
  "tckn",
];

function EducationForm({
  initial,
  pending,
  showVerification = false,
  onSubmit,
  onCancel,
}: {
  initial?: Education;
  pending: boolean;
  // Eğitmen bağlamı: e-Devlet belge türü + barkod alanlarını göster.
  showVerification?: boolean;
  onSubmit: (payload: EducationCreate) => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const [school, setSchool] = useState(initial?.school_name ?? "");
  const [degree, setDegree] = useState(initial?.degree ?? "");
  const [field, setField] = useState(initial?.field_of_study ?? "");
  const [startYear, setStartYear] = useState(
    initial?.start_year ? String(initial.start_year) : ""
  );
  const [endYear, setEndYear] = useState(
    initial?.end_year ? String(initial.end_year) : ""
  );
  const [docType, setDocType] = useState<DocumentType | "">(
    initial?.document_type ?? ""
  );
  const [barcode, setBarcode] = useState(initial?.verification_code ?? "");
  const [tckn, setTckn] = useState(initial?.verification_tckn ?? "");

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<EducationFieldKey, string>>
  >({});
  const [touched, setTouched] = useState<
    Partial<Record<EducationFieldKey, boolean>>
  >({});

  const fieldIds: Record<EducationFieldKey, string> = {
    school: `${uid}-okul`,
    endYear: `${uid}-bitis-yili`,
    tckn: `${uid}-tckn`,
  };

  const validateField = (
    key: EducationFieldKey,
    overrides?: {
      school?: string;
      startYear?: string;
      endYear?: string;
      tckn?: string;
    }
  ): string | undefined => {
    const vSchool = overrides?.school ?? school;
    const vStart = overrides?.startYear ?? startYear;
    const vEnd = overrides?.endYear ?? endYear;
    const vTckn = overrides?.tckn ?? tckn;

    switch (key) {
      case "school":
        return vSchool.trim() ? undefined : "Okul veya üniversite adını girin.";
      case "endYear": {
        const start = vStart.trim() ? Number(vStart) : null;
        const end = vEnd.trim() ? Number(vEnd) : null;
        if (start !== null && end !== null && end < start) {
          return `Bitiş yılı başlangıç yılından (${vStart.trim()}) önce olamaz.`;
        }
        return undefined;
      }
      case "tckn": {
        const clean = vTckn.trim();
        if (showVerification && clean && !/^\d{11}$/.test(clean)) {
          return "T.C. Kimlik No 11 haneli rakam olmalıdır.";
        }
        return undefined;
      }
    }
  };

  const applyFieldError = (key: EducationFieldKey, err: string | undefined) => {
    setFieldErrors((prev) => {
      if (prev[key] === err) return prev;
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const handleBlur = (key: EducationFieldKey) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    applyFieldError(key, validateField(key));
  };

  const updateErrorIfActive = (
    key: EducationFieldKey,
    overrides?: {
      school?: string;
      startYear?: string;
      endYear?: string;
      tckn?: string;
    }
  ) => {
    if (!touched[key] && !fieldErrors[key]) return;
    applyFieldError(key, validateField(key, overrides));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Partial<Record<EducationFieldKey, string>> = {};
    const nextTouched: Partial<Record<EducationFieldKey, boolean>> = { ...touched };

    for (const key of EDUCATION_FIELD_ORDER) {
      nextTouched[key] = true;
      const err = validateField(key);
      if (err) nextErrors[key] = err;
    }

    setTouched(nextTouched);
    setFieldErrors(nextErrors);

    const firstInvalid = EDUCATION_FIELD_ORDER.find((key) =>
      Boolean(nextErrors[key])
    );
    if (firstInvalid) {
      const el = document.getElementById(fieldIds[firstInvalid]);
      if (el) {
        el.scrollIntoView?.({ behavior: "smooth", block: "center" });
        el.focus();
      }
      return;
    }

    const start = startYear.trim() ? Number(startYear) : null;
    const end = endYear.trim() ? Number(endYear) : null;
    const tcknClean = tckn.trim();

    onSubmit({
      school_name: school.trim(),
      degree: degree.trim() || null,
      field_of_study: field.trim() || null,
      start_year: start,
      end_year: end,
      ...(showVerification
        ? {
            document_type: docType || null,
            verification_code: barcode.trim() || null,
            verification_tckn: tcknClean || null,
          }
        : {}),
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl bg-slate-50 p-4 "
    >
      <OutlinedInput
        id={fieldIds.school}
        label="Okul"
        required
        type="text"
        maxLength={200}
        value={school}
        onChange={(e) => {
          const val = e.target.value;
          setSchool(val);
          updateErrorIfActive("school", { school: val });
        }}
        onBlur={() => handleBlur("school")}
        placeholder="Örn. Boğaziçi Üniversitesi"
        error={fieldErrors.school}
        autoFocus
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <OutlinedInput
          id={`${uid}-derece`}
          label="Derece"
          type="text"
          maxLength={100}
          value={degree}
          onChange={(e) => setDegree(e.target.value)}
          placeholder="Örn. Lisans, Yüksek Lisans"
        />
        <OutlinedInput
          id={`${uid}-bolum`}
          label="Bölüm / Alan"
          type="text"
          maxLength={150}
          value={field}
          onChange={(e) => setField(e.target.value)}
          placeholder="Örn. Matematik"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <OutlinedInput
          id={`${uid}-baslangic-yili`}
          label="Başlangıç Yılı"
          type="number"
          min={1950}
          max={2100}
          value={startYear}
          onChange={(e) => {
            const val = e.target.value;
            setStartYear(val);
            updateErrorIfActive("endYear", { startYear: val });
          }}
          onBlur={() => {
            if (endYear.trim()) handleBlur("endYear");
          }}
          placeholder="2018"
        />
        <OutlinedInput
          id={fieldIds.endYear}
          label="Bitiş Yılı"
          type="number"
          min={1950}
          max={2100}
          value={endYear}
          onChange={(e) => {
            const val = e.target.value;
            setEndYear(val);
            updateErrorIfActive("endYear", { endYear: val });
          }}
          onBlur={() => handleBlur("endYear")}
          placeholder="2022"
          helper="Devam ediyorsa boş bırak"
          error={fieldErrors.endYear}
        />
      </div>

      {showVerification && (
        <div className="space-y-3 rounded-xl border border-marka-line bg-marka-soft/50 p-3.5 ">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-marka-metin-hover ">
              Diploma doğrulama (e-Devlet)
            </p>
            <p className="text-xs leading-relaxed text-slate-600 ">
              e-Devlet → &ldquo;Mezun Belgesi / Öğrenci Belgesi&rdquo; alıp{" "}
              <strong>barkodlu</strong> PDF&apos;i yükle, doğrulama kodunu ve
              TCKN&apos;ni gir. e-Devlet doğrulaması barkodun yanında TCKN ister;
              bu bilgi <strong>yalnızca yöneticiye</strong> gösterilir, herkese
              açık profilde görünmez. Belgedeki ad, hesabındaki adla aynı olmalı.
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-600 ">
              Belge türü
            </legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-2">
              {DOC_TYPE_OPTIONS.map((o) => (
                <RadioField
                  key={o.value}
                  name={`${uid}-doc-type`}
                  value={o.value}
                  checked={docType === o.value}
                  onChange={() => setDocType(o.value)}
                  label={o.label}
                />
              ))}
            </div>
          </fieldset>

          <OutlinedInput
            id={`${uid}-barkod`}
            label="e-Devlet doğrulama kodu / barkod"
            type="text"
            maxLength={60}
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Örn. AB12-CD34-…"
          />

          <OutlinedInput
            id={fieldIds.tckn}
            label="T.C. Kimlik No"
            type="text"
            inputMode="numeric"
            maxLength={11}
            value={tckn}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              setTckn(val);
              updateErrorIfActive("tckn", { tckn: val });
            }}
            onBlur={() => handleBlur("tckn")}
            placeholder="11 haneli rakam"
            helper="Yalnızca e-Devlet doğrulaması için yöneticiye gösterilir, profilde görünmez."
            error={fieldErrors.tckn}
            autoComplete="off"
          />
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={cancelBtn}>
          İptal
        </button>
        <button type="submit" disabled={pending} className={saveBtn}>
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </button>
      </div>
    </form>
  );
}

/* ─── Item ───────────────────────────────────────────────── */

const DOC_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx";

function DiplomaIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className={className} aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
    </svg>
  );
}

// Diploma/belge alanı: eğitmen panelinde yükle/değiştir, profilde indir linki.
function DocumentArea({
  edu,
  withDocument,
  onUploadDocument,
  uploading,
}: {
  edu: Education;
  withDocument: boolean;
  onUploadDocument?: (file: File) => void;
  uploading?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasDoc = !!edu.document_url;

  // Salt-okunur (profil) ve belge varsa: indirilebilir link.
  if (!withDocument) {
    if (!hasDoc) return null;
    return (
      <a
        href={edu.document_url!}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 "
      >
        <DiplomaIcon className="h-3.5 w-3.5" />
        Diploma / Belge
      </a>
    );
  }

  // Editable (eğitmen): yükle / değiştir.
  return (
    <div className="mt-2">
      <input
        ref={inputRef}
        type="file"
        accept={DOC_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadDocument?.(f);
          e.target.value = "";
        }}
      />
      {hasDoc ? (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={edu.document_url!}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 "
          >
            <DiplomaIcon className="h-3.5 w-3.5" />
            <span className="max-w-[160px] truncate">{edu.document_name || "Diploma"}</span>
          </a>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="rounded-lg px-2 py-1 text-xs font-medium text-marka-soft-fg transition hover:bg-marka-soft disabled:opacity-50 "
          >
            {uploading ? "Yükleniyor…" : "Değiştir"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 disabled:opacity-50 "
        >
          <DiplomaIcon className="h-3.5 w-3.5" />
          {uploading ? "Yükleniyor…" : "Diploma / Belge Yükle"}
        </button>
      )}
    </div>
  );
}

/** Eğitim kaydının diploma doğrulama durumu rozeti. Public (owner=false) yalnız
 *  VERIFIED'i görür; sahibi (owner=true) PENDING/REJECTED'i de görür. */
function VerificationStatusPill({ edu, owner }: { edu: Education; owner: boolean }) {
  const st = edu.verification_status;
  if (!st || st === "NONE") return null;

  if (st === "VERIFIED") {
    return (
      <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} className="h-3 w-3" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
        Diploma doğrulandı
      </span>
    );
  }
  if (!owner) return null; // public yalnız doğrulanmışı görür

  if (st === "PENDING") {
    return (
      <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ">
        ⏳ Doğrulama bekleniyor
      </span>
    );
  }
  // REJECTED
  return (
    <div className="mt-1.5">
      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ">
        ✕ Reddedildi
      </span>
      {edu.verification_note && (
        <p className="mt-1 text-[11px] text-rose-600 ">
          {edu.verification_note}
        </p>
      )}
    </div>
  );
}

function EducationItem({
  edu,
  editable,
  withDocument,
  onEdit,
  onDelete,
  onUploadDocument,
  uploading,
  deleting,
}: {
  edu: Education;
  editable: boolean;
  withDocument: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onUploadDocument: (file: File) => void;
  uploading: boolean;
  deleting: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const sub = subtitle(edu);
  const years = yearRange(edu);

  return (
    <div className="flex gap-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-marka-soft text-marka-soft-fg ">
        {CapIcon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900 ">
          {edu.school_name}
        </p>
        {sub && (
          <p className="mt-0.5 text-sm text-slate-600 ">
            {sub}
          </p>
        )}
        {years && (
          <p className="mt-0.5 text-xs text-slate-400 ">
            {years}
          </p>
        )}
        <DocumentArea
          edu={edu}
          withDocument={editable && withDocument}
          onUploadDocument={onUploadDocument}
          uploading={uploading}
        />
        {(withDocument || !editable) && (
          <VerificationStatusPill edu={edu} owner={editable} />
        )}
      </div>
      {editable && (
        <div className="flex shrink-0 items-start gap-1">
          {confirming ? (
            <>
              <button
                type="button"
                disabled={deleting}
                onClick={onDelete}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 "
              >
                {deleting ? "Siliniyor…" : "Sil"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition hover:bg-slate-100 "
              >
                Vazgeç
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="rounded-lg px-2 py-1 text-xs font-medium text-marka-soft-fg transition hover:bg-marka-soft "
              >
                Düzenle
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition hover:bg-slate-100 "
              >
                Sil
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Section ────────────────────────────────────────────── */

interface EducationSectionProps {
  editable?: boolean;
  educations?: Education[]; // read-only mod için
  // Eğitmen ise diploma/belge yükleme kontrolünü göster (rozet koşulu;
  // 5 Eyl 2026'dan beri yayın kapısı DEĞİL).
  withDocument?: boolean;
  /** Kendi kart kabuğu olmadan render et (üst kapsayıcı bölümü kendisi sağlar). */
  bare?: boolean;
}

export function EducationSection({
  editable = false,
  educations: readOnlyList,
  withDocument = false,
  bare = false,
}: EducationSectionProps) {
  const myEducations = useMyEducations(editable);
  const addMutation = useAddEducation();
  const updateMutation = useUpdateEducation();
  const deleteMutation = useDeleteEducation();
  const uploadMutation = useUploadEducationDocument();

  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const list = editable ? myEducations.data ?? [] : readOnlyList ?? [];
  const isLoading = editable && myEducations.isLoading;

  // Salt-okunur modda hiç kayıt yoksa bölümü tamamen gizle.
  if (!editable && list.length === 0) return null;

  const handleAdd = (payload: EducationCreate) =>
    addMutation.mutate(payload, {
      onSuccess: () => {
        toast.success("Eğitim bilgisi eklendi.");
        setAdding(false);
      },
      onError: (err) => toast.error(getErrorMessage(err, "Eklenemedi.")),
    });

  const handleUpdate = (id: number, payload: EducationCreate) =>
    updateMutation.mutate(
      { id, payload },
      {
        onSuccess: () => {
          toast.success("Eğitim bilgisi güncellendi.");
          setEditingId(null);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Güncellenemedi.")),
      }
    );

  const handleDelete = (id: number) =>
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success("Eğitim bilgisi silindi."),
      onError: (err) => toast.error(getErrorMessage(err, "Silinemedi.")),
    });

  const handleUploadDocument = (id: number, file: File) =>
    uploadMutation.mutate(
      { id, file },
      {
        onSuccess: () => toast.success("Diploma/belge yüklendi."),
        onError: (err) => toast.error(getErrorMessage(err, "Belge yüklenemedi.")),
      }
    );

  return (
    <div
      className={
        bare
          ? ""
          : "rounded-2xl bg-white px-6 py-5 shadow-sm ring-1 ring-slate-100 "
      }
    >
      <div className="flex items-center justify-between">
        <span className={labelCls}>Eğitim</span>
        {editable && !adding && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setAdding(true);
            }}
            className="inline-flex min-h-[44px] items-center rounded-lg px-2.5 text-xs font-medium text-marka-soft-fg transition hover:bg-marka-soft "
          >
            + Ekle
          </button>
        )}
      </div>

      <div className="mt-4 space-y-4">
        {isLoading ? (
          <div className="h-12 animate-pulse rounded-xl bg-slate-100 " />
        ) : (
          <>
            {list.map((edu) =>
              editable && editingId === edu.id ? (
                <EducationForm
                  key={edu.id}
                  initial={edu}
                  pending={updateMutation.isPending}
                  showVerification={withDocument}
                  onSubmit={(payload) => handleUpdate(edu.id, payload)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <EducationItem
                  key={edu.id}
                  edu={edu}
                  editable={editable}
                  withDocument={withDocument}
                  deleting={
                    deleteMutation.isPending &&
                    deleteMutation.variables === edu.id
                  }
                  uploading={
                    uploadMutation.isPending &&
                    uploadMutation.variables?.id === edu.id
                  }
                  onEdit={() => {
                    setAdding(false);
                    setEditingId(edu.id);
                  }}
                  onDelete={() => handleDelete(edu.id)}
                  onUploadDocument={(file) => handleUploadDocument(edu.id, file)}
                />
              )
            )}

            {editable && adding && (
              <EducationForm
                pending={addMutation.isPending}
                showVerification={withDocument}
                onSubmit={handleAdd}
                onCancel={() => setAdding(false)}
              />
            )}

            {editable && !adding && list.length === 0 && (
              <p className="text-sm italic text-slate-400 ">
                {withDocument
                  ? "Henüz eğitim bilgisi eklemedin. İlanını belgesiz de yayına gönderebilirsin; diploma/belge yükler ya da e-Devlet doğrulama barkodunu girersen doğrulandıktan sonra profilinde \"Diploması Doğrulandı\" rozeti görünür."
                  : "Henüz eğitim bilgisi eklemedin. İstersen okul, derece ve yıl bilgilerini ekleyebilirsin (zorunlu değil)."}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
