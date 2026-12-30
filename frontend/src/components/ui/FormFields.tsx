import {
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { PlainButton } from "./PlainButton";

/**
 * Etudya Form Bileşenleri — Figma "Essential Forms & Controls UI Kit"
 * (Outline Style 1: 58px yükseklik, kutu içi 12px etiket, 16px Inter girdi,
 * Default / Focus / Filled / Error / Validated / Disabled durumları) +
 * NN/g form kullanılabilirlik kuralları (`autocomplete="tel"`,
 * `autocomplete="one-time-code"`, affedici giriş, net yardımcı metin).
 *
 * Renkler Etudya'nın tek kaynak `--marka` token'ına bağlıdır.
 */

export interface CountryDialOption {
  iso: string;
  flag: string;
  dial: string;
  label: string;
  placeholder: string;
}

export const DIAL_COUNTRIES: readonly CountryDialOption[] = [
  { iso: "TR", flag: "🇹🇷", dial: "+90", label: "Türkiye", placeholder: "532 123 45 67" },
  { iso: "DE", flag: "🇩🇪", dial: "+49", label: "Almanya", placeholder: "151 2345 6789" },
  { iso: "GB", flag: "🇬🇧", dial: "+44", label: "Birleşik Krallık", placeholder: "7700 900077" },
  { iso: "US", flag: "🇺🇸", dial: "+1", label: "ABD / Kanada", placeholder: "650 555 0199" },
  { iso: "FR", flag: "🇫🇷", dial: "+33", label: "Fransa", placeholder: "6 12 34 56 78" },
  { iso: "NL", flag: "🇳🇱", dial: "+31", label: "Hollanda", placeholder: "6 12345678" },
  { iso: "AZ", flag: "🇦🇿", dial: "+994", label: "Azerbaycan", placeholder: "50 123 45 67" },
  { iso: "AE", flag: "🇦🇪", dial: "+971", label: "BAE", placeholder: "50 123 4567" },
  { iso: "IN", flag: "🇮🇳", dial: "+91", label: "Hindistan", placeholder: "98765 43210" },
] as const;

function boxBorderCls({
  focused,
  error,
  validated,
  disabled,
}: {
  focused: boolean;
  error?: boolean;
  validated?: boolean;
  disabled?: boolean;
}): string {
  if (disabled) {
    return "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed";
  }
  if (error) {
    return focused
      ? "border-rose-500 ring-2 ring-rose-500/15 bg-white"
      : "border-rose-400 bg-white";
  }
  if (focused) {
    return "border-marka-focus ring-2 ring-marka/15 bg-white";
  }
  if (validated) {
    return "border-emerald-500 bg-white";
  }
  return "border-slate-300 hover:border-slate-400 bg-white";
}

function labelColorCls({
  focused,
  error,
  validated,
  disabled,
}: {
  focused: boolean;
  error?: boolean;
  validated?: boolean;
  disabled?: boolean;
}): string {
  if (disabled) return "text-slate-400";
  if (error) return "text-rose-500";
  if (focused) return "text-marka-metin";
  if (validated) return "text-emerald-600";
  return "text-slate-500";
}

function ErrorAlertIcon({ className = "h-4 w-4 shrink-0 text-rose-500" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// ── 1. OutlinedInput (Figma Outline Style 1) ──────────────────────────────────

export interface OutlinedInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  helper?: string;
  error?: string;
  validated?: boolean;
  rightSlot?: ReactNode;
  wrapperClassName?: string;
}

export function OutlinedInput({
  label,
  helper,
  error,
  validated,
  rightSlot,
  wrapperClassName = "",
  className = "",
  id: propId,
  disabled,
  required,
  onFocus,
  onBlur,
  ...rest
}: OutlinedInputProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const helperId = `${id}-helper`;
  const [focused, setFocused] = useState(false);

  return (
    <div className={wrapperClassName}>
      <div
        className={`flex h-[58px] items-center gap-2 rounded-xl border px-4 py-2 transition ${boxBorderCls(
          { focused, error: Boolean(error), validated, disabled }
        )}`}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <label
            htmlFor={id}
            className={`truncate text-xs font-normal leading-none transition-colors ${labelColorCls(
              { focused, error: Boolean(error), validated, disabled }
            )}`}
          >
            {label}
            {required && (
              <span aria-hidden className="ml-0.5 text-rose-500">
                *
              </span>
            )}
          </label>
          <input
            id={id}
            disabled={disabled}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || helper ? helperId : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            className={`mt-1 w-full scroll-mt-28 bg-transparent text-base leading-tight text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 ${className}`}
            {...rest}
          />
        </div>
        {rightSlot ? (
          <div className="shrink-0">{rightSlot}</div>
        ) : error ? (
          <ErrorAlertIcon className="h-5 w-5 shrink-0 text-rose-500" />
        ) : validated ? (
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-5 w-5 shrink-0 text-emerald-500"
            aria-hidden
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
              clipRule="evenodd"
            />
          </svg>
        ) : null}
      </div>
      {(error || helper) && (
        <p
          id={helperId}
          role={error ? "alert" : undefined}
          className={`mt-1.5 flex items-start gap-1.5 text-xs leading-4 ${
            error ? "font-medium text-rose-600" : "text-slate-500"
          }`}
        >
          {error && <ErrorAlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
          <span>{error || helper}</span>
        </p>
      )}
    </div>
  );
}

// ── 2. OutlinedSelect ─────────────────────────────────────────────────────────

export interface OutlinedSelectProps
  extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  helper?: string;
  error?: string;
  wrapperClassName?: string;
}

export function OutlinedSelect({
  label,
  helper,
  error,
  wrapperClassName = "",
  className = "",
  id: propId,
  disabled,
  required,
  onFocus,
  onBlur,
  children,
  ...rest
}: OutlinedSelectProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const helperId = `${id}-helper`;
  const [focused, setFocused] = useState(false);

  return (
    <div className={wrapperClassName}>
      <div
        className={`relative flex h-[58px] items-center rounded-xl border px-4 py-2 transition ${boxBorderCls(
          { focused, error: Boolean(error), disabled }
        )}`}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between pr-6">
          <label
            htmlFor={id}
            className={`truncate text-xs font-normal leading-none transition-colors ${labelColorCls(
              { focused, error: Boolean(error), disabled }
            )}`}
          >
            {label}
            {required && (
              <span aria-hidden className="ml-0.5 text-rose-500">
                *
              </span>
            )}
          </label>
          <select
            id={id}
            disabled={disabled}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || helper ? helperId : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            className={`mt-1 w-full scroll-mt-28 appearance-none bg-transparent text-base leading-tight text-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 ${className}`}
            {...rest}
          >
            {children}
          </select>
        </div>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="pointer-events-none absolute right-3.5 h-4 w-4 text-slate-500"
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m5 7.5 5 5 5-5"
          />
        </svg>
      </div>
      {(error || helper) && (
        <p
          id={helperId}
          role={error ? "alert" : undefined}
          className={`mt-1.5 flex items-start gap-1.5 text-xs leading-4 ${
            error ? "font-medium text-rose-600" : "text-slate-500"
          }`}
        >
          {error && <ErrorAlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
          <span>{error || helper}</span>
        </p>
      )}
    </div>
  );
}

// ── 3. OutlinedTextarea ───────────────────────────────────────────────────────

export interface OutlinedTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  helper?: string;
  error?: string;
  wrapperClassName?: string;
}

export function OutlinedTextarea({
  label,
  helper,
  error,
  wrapperClassName = "",
  className = "",
  id: propId,
  disabled,
  required,
  onFocus,
  onBlur,
  ...rest
}: OutlinedTextareaProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const helperId = `${id}-helper`;
  const [focused, setFocused] = useState(false);

  return (
    <div className={wrapperClassName}>
      <div
        className={`flex flex-col rounded-xl border px-4 py-2.5 transition ${boxBorderCls(
          { focused, error: Boolean(error), disabled }
        )}`}
      >
        <label
          htmlFor={id}
          className={`text-xs font-normal leading-none transition-colors ${labelColorCls(
            { focused, error: Boolean(error), disabled }
          )}`}
        >
          {label}
          {required && (
            <span aria-hidden className="ml-0.5 text-rose-500">
              *
            </span>
          )}
        </label>
        <textarea
          id={id}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || helper ? helperId : undefined}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`mt-1.5 w-full scroll-mt-28 resize-y bg-transparent text-base leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400 ${className}`}
          {...rest}
        />
      </div>
      {(error || helper) && (
        <p
          id={helperId}
          role={error ? "alert" : undefined}
          className={`mt-1.5 flex items-start gap-1.5 text-xs leading-4 ${
            error ? "font-medium text-rose-600" : "text-slate-500"
          }`}
        >
          {error && <ErrorAlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
          <span>{error || helper}</span>
        </p>
      )}
    </div>
  );
}

// ── 4. PasswordField (Figma Password + NN/g klavye erişilebilir Göster/Gizle) ──

export type PasswordFieldProps = Omit<OutlinedInputProps, "type" | "rightSlot">;

export function PasswordField(props: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <OutlinedInput
      {...props}
      type={visible ? "text" : "password"}
      rightSlot={
        <PlainButton
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-marka/30"
        >
          {visible ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              className="h-4 w-4"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88"
              />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              className="h-4 w-4"
              aria-hidden
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
              />
            </svg>
          )}
          <span>{visible ? "Gizle" : "Göster"}</span>
        </PlainButton>
      }
    />
  );
}

// ── 5. PhoneNumberField (Figma 7:2748 / 7:2746 / 7:2742 split 2-box) ──────────

export interface PhoneNumberFieldProps {
  label?: string;
  dialCode: string;
  onDialCodeChange: (dial: string) => void;
  nationalNumber: string;
  onNationalNumberChange: (val: string) => void;
  helper?: string;
  error?: string;
  validated?: boolean;
  disabled?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  id?: string;
}

export function PhoneNumberField({
  label = "Cep telefonu",
  dialCode,
  onDialCodeChange,
  nationalNumber,
  onNationalNumberChange,
  helper,
  error,
  validated,
  disabled,
  required,
  autoFocus,
  id: propId,
}: PhoneNumberFieldProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const helperId = `${id}-helper`;
  const [focused, setFocused] = useState(false);

  const selected =
    DIAL_COUNTRIES.find((c) => c.dial === dialCode) ?? DIAL_COUNTRIES[0];
  const borderCls = boxBorderCls({
    focused,
    error: Boolean(error),
    validated,
    disabled,
  });

  return (
    <div>
      <div className="flex items-stretch gap-2">
        {/* Sol kutu: Ülke bayrağı + alan kodu seçici (Figma Country Code) */}
        <div
          className={`relative flex h-[58px] w-[100px] shrink-0 items-center rounded-xl border px-2.5 transition sm:w-[132px] sm:px-3 ${borderCls}`}
        >
          <span className="pointer-events-none mr-1 text-base leading-none sm:mr-1.5 sm:text-lg" aria-hidden>
            {selected.flag}
          </span>
          <span className="pointer-events-none text-sm font-normal text-slate-700 sm:text-base">
            {selected.dial}
          </span>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            className="pointer-events-none ml-auto h-4 w-4 text-slate-500"
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m5 7.5 5 5 5-5"
            />
          </svg>
          <select
            aria-label="Ülke kodu"
            disabled={disabled}
            value={selected.dial}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => onDialCodeChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          >
            {DIAL_COUNTRIES.map((c) => (
              <option key={c.iso} value={c.dial}>
                {c.flag} {c.label} ({c.dial})
              </option>
            ))}
          </select>
        </div>

        {/* Sağ kutu: Kutu içi etiketli telefon girişi (Figma Input) */}
        <div
          className={`flex h-[58px] min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 py-2 transition sm:px-4 ${borderCls}`}
        >
          <div className="flex min-w-0 flex-1 flex-col justify-between">
            <label
              htmlFor={id}
              className={`truncate text-xs font-normal leading-none transition-colors ${labelColorCls(
                { focused, error: Boolean(error), validated, disabled }
              )}`}
            >
              {label}
              {required && (
                <span aria-hidden className="ml-0.5 text-rose-500">
                  *
                </span>
              )}
            </label>
            <input
              id={id}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus={autoFocus}
              disabled={disabled}
              required={required}
              value={nationalNumber}
              placeholder={selected.placeholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error || helper ? helperId : undefined}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => onNationalNumberChange(e.target.value)}
              className="mt-1 w-full scroll-mt-28 bg-transparent text-base leading-tight text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-400"
            />
          </div>
          {error ? (
            <ErrorAlertIcon className="h-5 w-5 shrink-0 text-rose-500" />
          ) : validated ? (
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-5 w-5 shrink-0 text-emerald-500"
              aria-hidden
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                clipRule="evenodd"
              />
            </svg>
          ) : null}
        </div>
      </div>

      {(error || helper) && (
        <p
          id={helperId}
          role={error ? "alert" : undefined}
          className={`mt-1.5 flex items-start gap-1.5 text-xs leading-4 ${
            error ? "font-medium text-rose-600" : "text-slate-500"
          }`}
        >
          {error && <ErrorAlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
          <span>{error || helper}</span>
        </p>
      )}
    </div>
  );
}

// ── 6. OtpCodeField (NN/g 6-kutulu, paste & one-time-code destekli) ──────────

export interface OtpCodeFieldProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  error?: string;
  disabled?: boolean;
  label?: string;
}

export function OtpCodeField({
  value,
  onChange,
  onComplete,
  length = 6,
  error,
  disabled,
  label = "Doğrulama kodu",
}: OtpCodeFieldProps) {
  const uid = useId();
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const updateCode = (next: string, focusIndex?: number) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (typeof focusIndex === "number") {
      const clamped = Math.max(0, Math.min(length - 1, focusIndex));
      inputRefs.current[clamped]?.focus();
    }
    if (clean.length === length) {
      onComplete?.(clean);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = digits.slice();
      next[index] = "";
      updateCode(next.join(""));
      return;
    }
    // Mobil autofill / yapıştırma tek input'a birden fazla rakam getirebilir.
    if (clean.length > 1) {
      updateCode(clean, Math.min(clean.length, length - 1));
      return;
    }
    const next = digits.slice();
    next[index] = clean;
    updateCode(next.join(""), index < length - 1 ? index + 1 : undefined);
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      const next = digits.slice();
      next[index - 1] = "";
      updateCode(next.join(""), index - 1);
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (pasted) {
      updateCode(pasted, Math.min(pasted.length, length - 1));
    }
  };

  return (
    <div>
      <label
        htmlFor={`${uid}-otp-0`}
        className="mb-2 block text-xs font-medium text-slate-500"
      >
        {label}
      </label>
      <div className="flex items-center gap-2 sm:gap-2.5">
        {digits.map((digit, i) => (
          <input
            key={i}
            id={`${uid}-otp-${i}`}
            ref={(el) => {
              inputRefs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={i === 0 ? length : 1}
            autoFocus={i === 0}
            disabled={disabled}
            value={digit}
            aria-label={`${label} ${i + 1}. hane`}
            aria-invalid={error ? true : undefined}
            onChange={(e) => handleDigitChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            className={`h-14 w-11 rounded-xl border text-center text-xl font-semibold tabular-nums text-slate-900 outline-none transition sm:w-12 ${
              error
                ? "border-rose-400 bg-rose-50/30 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                : digit
                  ? "border-slate-400 bg-white focus:border-marka-focus focus:ring-2 focus:ring-marka/15"
                  : "border-slate-300 bg-white focus:border-marka-focus focus:ring-2 focus:ring-marka/15"
            } disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400`}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-rose-500">
          {error}
        </p>
      )}
    </div>
  );
}

// ── 7. SearchField (Figma 7:1167 / 7:1168) ────────────────────────────────────

export interface SearchFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label?: string;
  onClear?: () => void;
  wrapperClassName?: string;
}

export function SearchField({
  label,
  onClear,
  wrapperClassName = "",
  className = "",
  value,
  disabled,
  id: propId,
  onFocus,
  onBlur,
  ...rest
}: SearchFieldProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const [focused, setFocused] = useState(false);
  const hasValue = typeof value === "string" ? value.length > 0 : Boolean(value);

  return (
    <div className={wrapperClassName}>
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-medium text-slate-500"
        >
          {label}
        </label>
      )}
      <div
        className={`flex h-[46px] items-center gap-2.5 rounded-xl border px-3.5 transition ${boxBorderCls(
          { focused, disabled }
        )}`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="h-5 w-5 shrink-0 text-slate-400"
          aria-hidden
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z"
          />
        </svg>
        <input
          id={id}
          type="search"
          value={value}
          disabled={disabled}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed sm:text-base ${className}`}
          {...rest}
        />
        {hasValue && onClear && !disabled && (
          <PlainButton
            type="button"
            onClick={onClear}
            aria-label="Aramayı temizle"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden
            >
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </PlainButton>
        )}
      </div>
    </div>
  );
}

// ── 8. CheckboxField (Figma 30:6379 — 24x24 rounded-[8px] + inner bg-marka) ───

export interface CheckboxFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label: ReactNode;
  description?: string;
  error?: string;
  wrapperClassName?: string;
}

export function CheckboxField({
  label,
  description,
  error,
  wrapperClassName = "",
  checked,
  disabled,
  id: propId,
  className: _className,
  ...rest
}: CheckboxFieldProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const isChecked = Boolean(checked);

  return (
    <div className={wrapperClassName}>
      <label
        htmlFor={id}
        className={`group inline-flex items-start gap-3 ${
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
        }`}
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          className="peer sr-only"
          {...rest}
        />
        <span
          aria-hidden
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border p-[2px] transition peer-focus-visible:ring-2 peer-focus-visible:ring-marka/30 ${
            error
              ? "border-rose-400"
              : isChecked
                ? "border-marka-mid"
                : "border-slate-300 bg-white group-hover:border-slate-400"
          }`}
        >
          <span
            className={`flex h-full w-full items-center justify-center rounded-[5px] transition ${
              isChecked ? "bg-marka text-marka-fg" : "bg-transparent"
            }`}
          >
            {isChecked && (
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                className="h-3.5 w-3.5"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.5 8.5 6.5 11.5 12.5 5"
                />
              </svg>
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1 text-sm leading-snug text-slate-800">
          <span>{label}</span>
          {description && (
            <span className="mt-0.5 block text-xs text-slate-500">
              {description}
            </span>
          )}
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-1 pl-9 text-xs text-rose-500">
          {error}
        </p>
      )}
    </div>
  );
}

// ── 9. RadioField (Figma 30:6511 + NN/g dairesel tek-seçim ayrımı) ────────────

export interface RadioFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label: ReactNode;
  description?: string;
  wrapperClassName?: string;
}

export function RadioField({
  label,
  description,
  wrapperClassName = "",
  checked,
  disabled,
  id: propId,
  className: _className,
  ...rest
}: RadioFieldProps) {
  const autoId = useId();
  const id = propId ?? autoId;
  const isChecked = Boolean(checked);

  return (
    <label
      htmlFor={id}
      className={`group inline-flex items-start gap-3 ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      } ${wrapperClassName}`}
    >
      <input
        id={id}
        type="radio"
        checked={checked}
        disabled={disabled}
        className="peer sr-only"
        {...rest}
      />
      <span
        aria-hidden
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border p-[3px] transition peer-focus-visible:ring-2 peer-focus-visible:ring-marka/30 ${
          isChecked
            ? "border-marka-mid"
            : "border-slate-300 bg-white group-hover:border-slate-400"
        }`}
      >
        <span
          className={`h-full w-full rounded-full transition ${
            isChecked ? "bg-marka" : "bg-transparent"
          }`}
        />
      </span>
      <span className="min-w-0 flex-1 text-sm leading-snug text-slate-800">
        <span>{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs text-slate-500">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

// ── 10. ToggleField (Figma 4:10674 — 40x20 switch + NN/g anında etkili) ──────

export interface ToggleFieldProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: ReactNode;
  description?: string;
  disabled?: boolean;
  id?: string;
  wrapperClassName?: string;
}

export function ToggleField({
  checked,
  onChange,
  label,
  description,
  disabled,
  id: propId,
  wrapperClassName = "",
}: ToggleFieldProps) {
  const autoId = useId();
  const id = propId ?? autoId;

  return (
    <div className={`flex items-start justify-between gap-4 ${wrapperClassName}`}>
      {(label || description) && (
        <label
          htmlFor={id}
          className={`min-w-0 flex-1 ${
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
          }`}
        >
          {label && (
            <span className="block text-sm font-medium text-slate-800">
              {label}
            </span>
          )}
          {description && (
            <span className="mt-0.5 block text-xs text-slate-500">
              {description}
            </span>
          )}
        </label>
      )}
      <PlainButton
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="relative mt-0.5 inline-flex h-5 w-10 shrink-0 items-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-marka/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className={`h-3 w-full rounded-full transition-colors ${
            checked ? "bg-marka/35" : "bg-slate-200"
          }`}
        />
        <span
          className={`absolute left-0 h-5 w-5 rounded-full shadow-sm transition-transform ${
            checked
              ? "translate-x-5 bg-marka"
              : "translate-x-0 bg-slate-400"
          }`}
        />
      </PlainButton>
    </div>
  );
}
