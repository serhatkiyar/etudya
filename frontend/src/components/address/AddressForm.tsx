import { FormEvent, useId, useRef, useState } from "react";
import { LocationPreview } from "@/components/LocationPreview";
import { AddressMapModal } from "@/components/address/AddressMapModal";
import {
  CheckboxField,
  DIAL_COUNTRIES,
  OutlinedInput,
  OutlinedTextarea,
  PhoneNumberField,
} from "@/components/ui/FormFields";
import type { SavedAddress, SavedAddressCreate } from "@/types";

const saveBtn =
  "rounded-xl bg-marka px-5 py-2 text-sm font-semibold text-marka-fg shadow-sm transition hover:bg-marka-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-50";

const cancelBtn =
  "rounded-xl px-4 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 ";

// Yapısal il/ilçe: Cıncık Teslimat bölge kontrolünün OTORİTESİ (İP-19 / K-10 —
// harita pin'i artık otorite DEĞİL; yarıçap kalktı, yerini ilçe listesi aldı).
// Bu yüzden ikisi de zorunludur: boş ilçe, siparişi sessizce "bölge dışı"
// yapar ve düşeceği dış kargo kuyruğu henüz yazılmadı (denetim B-3).
// Merkez ilçeler önde; datalist serbest yazıma da izin verir.
const ADANA_DISTRICTS = [
  "Seyhan",
  "Yüreğir",
  "Çukurova",
  "Sarıçam",
  "Ceyhan",
  "Kozan",
  "İmamoğlu",
  "Karaisalı",
  "Karataş",
  "Pozantı",
  "Saimbeyli",
  "Tufanbeyli",
  "Yumurtalık",
  "Aladağ",
  "Feke",
];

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

function buildPhonePayload(dial: string, national: string): string | null {
  const digits = national.replace(/\D/g, "");
  if (!digits) return null;
  const full =
    dial === "+90" && digits.startsWith("0")
      ? `${dial}${digits.slice(1)}`
      : `${dial}${digits}`;
  return full.slice(0, 30);
}

type AddressFieldKey = "title" | "location" | "city" | "district" | "addressLine";

const FIELD_ORDER: readonly AddressFieldKey[] = [
  "title",
  "location",
  "city",
  "district",
  "addressLine",
];

interface AddressFormProps {
  initial?: Partial<SavedAddress> | null;
  pending: boolean;
  submitLabel?: string;
  /** true ise konum (lat/lng) seçilmeden kaydedilemez. */
  requireLocation?: boolean;
  /** Varsayılan adres kutusunu gösterme (örn. ilk adres zaten varsayılan olacaksa). */
  hideDefaultToggle?: boolean;
  /**
   * `true`: form kendi gri kutusunu çizmez — modalın içinde açılırken
   * (Ayarlar > Adreslerim) kutu içinde kutu görünmesin diye.
   */
  duz?: boolean;
  onSubmit: (payload: SavedAddressCreate) => void;
  onCancel?: () => void;
}

/**
 * Adres ekle/düzenle formu — rezervasyon ekranı ve ayarlar tek tasarımı paylaşsın
 * diye ortak. Başlık, haritadan konum + önizleme, adres satırı, kapı/daire,
 * tarif/not ve varsayılan adres alanlarını içerir.
 */
export function AddressForm({
  initial,
  pending,
  submitLabel = "Kaydet",
  requireLocation = false,
  hideDefaultToggle = false,
  duz = false,
  onSubmit,
  onCancel,
}: AddressFormProps) {
  // Etiket↔girdi bağlantısı için benzersiz önek: aynı form (ör. "yeni adres"
  // ile "adresi düzenle") aynı anda iki kez render edilebilir; sabit id
  // kullanmak etiketi yanlış girdiye bağlardı.
  const uid = useId();
  const initialPhone = splitInitialPhone(initial?.phone ?? "");

  const [title, setTitle] = useState(initial?.title ?? "");
  const [recipientName, setRecipientName] = useState(initial?.recipient_name ?? "");
  const [phoneDial, setPhoneDial] = useState(initialPhone.dial);
  const [phoneNational, setPhoneNational] = useState(initialPhone.national);
  const [addressLine, setAddressLine] = useState(initial?.address_line ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [doorNo, setDoorNo] = useState(initial?.door_no ?? "");
  const [aptNo, setAptNo] = useState(initial?.apt_no ?? "");
  const [directions, setDirections] = useState(initial?.directions ?? "");
  const [lat, setLat] = useState<number | null>(initial?.location_lat ?? null);
  const [lng, setLng] = useState<number | null>(initial?.location_lng ?? null);
  const [isDefault, setIsDefault] = useState(initial?.is_default ?? false);
  const [showMap, setShowMap] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AddressFieldKey, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<AddressFieldKey, boolean>>>({});

  const locationBoxRef = useRef<HTMLDivElement | null>(null);
  const locationBtnRef = useRef<HTMLButtonElement | null>(null);

  const fieldIds: Record<Exclude<AddressFieldKey, "location">, string> = {
    title: `${uid}-adres-basligi`,
    city: `${uid}-il`,
    district: `${uid}-ilce`,
    addressLine: `${uid}-adres-mahalle-sokak-cadde`,
  };

  const validateField = (
    key: AddressFieldKey,
    overrides?: {
      title?: string;
      lat?: number | null;
      city?: string;
      district?: string;
      addressLine?: string;
    }
  ): string | undefined => {
    const vTitle = overrides?.title ?? title;
    const vLat = overrides && "lat" in overrides ? overrides.lat : lat;
    const vCity = overrides?.city ?? city;
    const vDistrict = overrides?.district ?? district;
    const vAddressLine = overrides?.addressLine ?? addressLine;

    switch (key) {
      case "title":
        return vTitle.trim() ? undefined : "Adres başlığı girin (ör. Ev, Kütüphane, İş).";
      case "location":
        return requireLocation && vLat == null
          ? "Haritadan konum işaretleyin."
          : undefined;
      case "city":
        return vCity.trim() ? undefined : "İl bilgisini girin.";
      case "district":
        return vDistrict.trim()
          ? undefined
          : "İlçe bilgisini girin; teslimat bölgesi ilçeye göre belirlenir.";
      case "addressLine":
        return vAddressLine.trim()
          ? undefined
          : "Mahalle, sokak veya cadde bilgisini girin.";
    }
  };

  const handleFieldBlur = (key: Exclude<AddressFieldKey, "location">) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const err = validateField(key);
    setFieldErrors((prev) => {
      if (prev[key] === err) return prev;
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const updateFieldErrorIfActive = (
    key: AddressFieldKey,
    overrides?: {
      title?: string;
      lat?: number | null;
      city?: string;
      district?: string;
      addressLine?: string;
    }
  ) => {
    if (!touched[key] && !fieldErrors[key]) return;
    const err = validateField(key, overrides);
    setFieldErrors((prev) => {
      if (prev[key] === err) return prev;
      const next = { ...prev };
      if (err) next[key] = err;
      else delete next[key];
      return next;
    });
  };

  const focusField = (key: AddressFieldKey) => {
    if (key === "location") {
      locationBoxRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      locationBtnRef.current?.focus();
      return;
    }
    const el = document.getElementById(fieldIds[key]);
    if (el) {
      el.scrollIntoView?.({ behavior: "smooth", block: "center" });
      el.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Partial<Record<AddressFieldKey, string>> = {};
    const nextTouched: Partial<Record<AddressFieldKey, boolean>> = { ...touched };

    for (const key of FIELD_ORDER) {
      nextTouched[key] = true;
      const err = validateField(key);
      if (err) nextErrors[key] = err;
    }

    setTouched(nextTouched);
    setFieldErrors(nextErrors);

    const firstInvalid = FIELD_ORDER.find((key) => Boolean(nextErrors[key]));
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    onSubmit({
      title: title.trim(),
      recipient_name: recipientName.trim() || null,
      phone: buildPhonePayload(phoneDial, phoneNational),
      address_line: addressLine.trim(),
      city: city.trim(),
      district: district.trim(),
      door_no: doorNo.trim() || null,
      apt_no: aptNo.trim() || null,
      directions: directions.trim() || null,
      location_lat: lat,
      location_lng: lng,
      is_default: isDefault,
    });
  };

  const districtListId = `${uid}-address-district-options`;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className={duz ? "space-y-4" : "space-y-3 rounded-xl bg-slate-50 p-4 "}
    >
      <OutlinedInput
        id={fieldIds.title}
        label="Adres Başlığı "
        required
        type="text"
        maxLength={80}
        value={title}
        onChange={(e) => {
          const val = e.target.value;
          setTitle(val);
          updateFieldErrorIfActive("title", { title: val });
        }}
        onBlur={() => handleFieldBlur("title")}
        placeholder="Örn. Ev, Kütüphane, İş"
        error={fieldErrors.title}
        autoFocus
      />

      {/* Alıcı — boş bırakılırsa siparişte hesap sahibinin adı/telefonu kullanılır */}
      <OutlinedInput
        id={`${uid}-alici-adi-soyadi`}
        label="Adı Soyadı"
        type="text"
        maxLength={150}
        autoComplete="name"
        value={recipientName}
        onChange={(e) => setRecipientName(e.target.value)}
        placeholder="Örn. Ayşe Yılmaz"
        helper="Boş bırakılırsa hesap sahibinin adı kullanılır"
      />

      <PhoneNumberField
        id={`${uid}-telefon`}
        label="Telefon"
        dialCode={phoneDial}
        onDialCodeChange={setPhoneDial}
        nationalNumber={phoneNational}
        onNationalNumberChange={setPhoneNational}
        helper="Boş bırakılırsa hesap sahibinin telefonu kullanılır"
      />

      {/* Konum seçimi + önizleme */}
      <div
        ref={locationBoxRef}
        className={`rounded-xl border bg-white p-3 transition ${
          fieldErrors.location ? "border-rose-400" : "border-slate-300"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <span
              className={`text-xs font-normal leading-none ${
                fieldErrors.location ? "text-rose-500" : "text-slate-500"
              }`}
            >
              Konum
              {requireLocation && (
                <span aria-hidden className="ml-0.5 text-rose-500">
                  *
                </span>
              )}
            </span>
            <span
              className={`mt-1 flex items-center gap-1.5 text-sm font-medium ${
                lat != null ? "text-emerald-600" : "text-slate-600"
              }`}
            >
              {lat != null ? (
                <>
                  <svg
                    className="h-4 w-4 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Konum işaretlendi
                </>
              ) : (
                "Konum işaretlenmedi"
              )}
            </span>
          </div>
          <button
            ref={locationBtnRef}
            type="button"
            onClick={() => setShowMap(true)}
            aria-describedby={fieldErrors.location ? `${uid}-konum-error` : undefined}
            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-marka-metin transition hover:bg-marka-soft hover:text-marka-metin-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-marka/30"
          >
            {lat != null ? "Değiştir" : "Haritadan Seç"}
          </button>
        </div>
        {lat != null && lng != null && (
          <div className="mt-3">
            <LocationPreview lat={lat} lng={lng} height={140} />
          </div>
        )}
        {fieldErrors.location && (
          <p
            id={`${uid}-konum-error`}
            role="alert"
            className="mt-2 flex items-start gap-1.5 text-xs font-medium leading-4 text-rose-600"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500"
              aria-hidden
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{fieldErrors.location}</span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <OutlinedInput
          id={fieldIds.city}
          label="İl "
          required
          type="text"
          maxLength={100}
          autoComplete="address-level1"
          value={city}
          onChange={(e) => {
            const val = e.target.value;
            setCity(val);
            updateFieldErrorIfActive("city", { city: val });
          }}
          onBlur={() => handleFieldBlur("city")}
          placeholder="Örn. Adana"
          error={fieldErrors.city}
        />
        <div>
          <OutlinedInput
            id={fieldIds.district}
            label="İlçe "
            required
            type="text"
            maxLength={100}
            autoComplete="address-level2"
            value={district}
            onChange={(e) => {
              const val = e.target.value;
              setDistrict(val);
              updateFieldErrorIfActive("district", { district: val });
            }}
            onBlur={() => handleFieldBlur("district")}
            placeholder="Örn. Seyhan"
            list={districtListId}
            error={fieldErrors.district}
          />
          {city.trim().toLocaleLowerCase("tr") === "adana" && (
            <datalist id={districtListId}>
              {ADANA_DISTRICTS.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          )}
        </div>
      </div>

      <OutlinedTextarea
        id={fieldIds.addressLine}
        label="Adres (Mahalle, Sokak, Cadde) "
        required
        rows={2}
        maxLength={2000}
        autoComplete="street-address"
        value={addressLine}
        onChange={(e) => {
          const val = e.target.value;
          setAddressLine(val);
          updateFieldErrorIfActive("addressLine", { addressLine: val });
        }}
        onBlur={() => handleFieldBlur("addressLine")}
        placeholder="Örn. Reşatbey Mah. Atatürk Cad."
        error={fieldErrors.addressLine}
      />

      <div className="grid grid-cols-2 gap-3">
        <OutlinedInput
          id={`${uid}-dis-kapi-no`}
          label="Dış Kapı No"
          type="text"
          maxLength={20}
          value={doorNo}
          onChange={(e) => setDoorNo(e.target.value)}
        />
        <OutlinedInput
          id={`${uid}-daire-no`}
          label="Daire No"
          type="text"
          maxLength={20}
          value={aptNo}
          onChange={(e) => setAptNo(e.target.value)}
        />
      </div>

      <OutlinedTextarea
        id={`${uid}-tarif-not`}
        label="Tarif / Not"
        rows={2}
        maxLength={2000}
        value={directions}
        onChange={(e) => setDirections(e.target.value)}
        placeholder="Örn. Apartman girişi arka tarafta, zili çalışmıyor"
        helper="Adresin kolay bulunması için bina girişi, kat veya zil notu ekleyebilirsin"
      />

      {!hideDefaultToggle && (
        <CheckboxField
          label="Varsayılan adresim yap"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
        />
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={cancelBtn}>
            İptal
          </button>
        )}
        <button type="submit" disabled={pending} className={saveBtn}>
          {pending ? "Kaydediliyor…" : submitLabel}
        </button>
      </div>

      {showMap && (
        <AddressMapModal
          initialLat={lat}
          initialLng={lng}
          onCancel={() => setShowMap(false)}
          onConfirm={(la, ln, addr) => {
            setLat(la);
            setLng(ln);
            updateFieldErrorIfActive("location", { lat: la });
            if (addr && !addressLine.trim()) {
              setAddressLine(addr);
              updateFieldErrorIfActive("addressLine", { addressLine: addr });
            }
            setShowMap(false);
          }}
        />
      )}
    </form>
  );
}
