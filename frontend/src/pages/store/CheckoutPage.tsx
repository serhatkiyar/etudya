import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ROUTES } from "@/lib/routes";
import { Seo } from "@/components/Seo";
import { StoreLayout } from "@/pages/store/StoreLayout";
import { formatTL } from "@/lib/money";
import { isSelected } from "@/lib/cart";
import { estimateDelivery } from "@/lib/delivery";
import { useDeliveryInfo } from "@/hooks/useDelivery";
import { getLegalDoc, OPERATOR } from "@/lib/legalContent";
import { validateCart } from "@/api/store";
import { PaymentBranchNotice } from "@/components/PaymentBranchNotice";
import { usePaymentAvailability } from "@/hooks/useFeatureFlags";
import { blockedBranchesForCart, type PaymentBranch } from "@/lib/paymentAvailability";
import { useCreateOrder } from "@/hooks/useStore";
import { useMyAddresses, useAddAddress } from "@/hooks/useAddresses";
import { AddressForm } from "@/components/address/AddressForm";
import { CheckboxField, OutlinedInput } from "@/components/ui/FormFields";
import { useCartStore } from "@/store/cartStore";
import { toast } from "@/store/toastStore";

export default function CheckoutPage() {
  const uid = useId();
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const removeSelected = useCartStore((s) => s.removeSelected);
  const couponCode = useCartStore((s) => s.couponCode);
  const setCoupon = useCartStore((s) => s.setCoupon);
  const [couponInput, setCouponInput] = useState(couponCode ?? "");
  const [consent, setConsent] = useState(false);

  const [addressError, setAddressError] = useState<string | undefined>(undefined);
  const [consentError, setConsentError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | undefined>(undefined);

  const addressSectionRef = useRef<HTMLDivElement | null>(null);
  const consentSectionRef = useRef<HTMLDivElement | null>(null);
  const couponSectionRef = useRef<HTMLDivElement | null>(null);
  const issuesSectionRef = useRef<HTMLUListElement | null>(null);
  const blockedSectionRef = useRef<HTMLDivElement | null>(null);

  const consentId = `${uid}-consent`;
  const couponInputId = `${uid}-coupon`;

  const selectedItems = useMemo(() => items.filter(isSelected), [items]);
  const cartLines = useMemo(
    () => selectedItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
    [selectedItems]
  );

  const {
    data: validation,
    isLoading,
    isError: validationError,
  } = useQuery({
    queryKey: ["store", "cart", "validate", cartLines, couponCode],
    queryFn: () => validateCart(cartLines, couponCode),
    enabled: cartLines.length > 0,
  });

  const { data: availability } = usePaymentAvailability();
  const { data: addresses } = useMyAddresses();
  const [addressId, setAddressId] = useState<number | undefined>(undefined);
  const createOrder = useCreateOrder();

  const discount = Number(validation?.discount ?? 0);
  const couponError = validation?.coupon_error ?? null;

  const hasPhysical = validation?.has_physical ?? false;
  const defaultAddr = addresses?.find((a) => a.is_default) ?? addresses?.[0];
  const selectedAddr = addressId ?? defaultAddr?.id;

  const activeAddressError = hasPhysical && !selectedAddr ? addressError : undefined;

  if (selectedItems.length === 0) {
    return (
      <StoreLayout title="Ödeme" minimalHeader>
        <div className="mx-auto max-w-md py-20 text-center">
          <p className="text-slate-600 ">Sepetinde seçili ürün yok.</p>
          <Link to={ROUTES.storeCart} className="mt-4 inline-block text-sm font-medium underline">
            Sepete dön
          </Link>
        </div>
      </StoreLayout>
    );
  }

  // Kapalı ödeme kolu sepette varsa checkout hiç başlatılmaz (backend son
  // savunma olarak 503 döner; kullanıcı oraya kadar gitmemeli).
  //
  // FAIL-CLOSED: `cart/validate` **patlarsa** `blocked_payment_branches` boş
  // gelir ve buton açık kalırdı — bu, `lib/paymentAvailability`'nin başındaki
  // doktrinin tersi olurdu. O yüzden sorgu hatasında kolları doğrudan uygunluk
  // ucundan hesaplıyoruz (sepet satırlarının satıcı tipleriyle).
  const blockedBranches = (
    validationError
      ? blockedBranchesForCart(
          availability,
          (validation?.items ?? cartLines).map((i) =>
            "seller_type" in i ? (i as { seller_type: string }).seller_type : "TUTOR",
          ),
        )
      : (validation?.blocked_payment_branches ?? []).filter(
          (b): b is PaymentBranch =>
            b === "store" || b === "tutor_marketplace" || b === "library_marketplace",
        )
  ) as PaymentBranch[];

  function placeOrder() {
    setSubmitError(undefined);

    if (isLoading) {
      setSubmitError("Sipariş özeti hesaplanıyor, lütfen bir saniye bekle.");
      return;
    }
    if (validationError || !validation) {
      setSubmitError("Sipariş özeti doğrulanamadı. Lütfen sayfayı yenileyip tekrar dene.");
      return;
    }
    if (blockedBranches.length > 0) {
      setSubmitError("Sepetindeki bazı ürünler için ödeme şu an kapalı; yukarıdaki uyarıyı incele.");
      blockedSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      return;
    }

    const missingAddress = hasPhysical && !selectedAddr;
    const missingConsent = !consent;

    setAddressError(
      missingAddress
        ? "Teslimat adresi seçmeli veya yeni bir adres kaydetmelisin."
        : undefined
    );
    setConsentError(
      missingConsent
        ? "Devam etmek için Ön Bilgilendirme Koşulları ve Mesafeli Satış Sözleşmesi'ni onaylamalısın."
        : undefined
    );

    if (validation.issues.length > 0) {
      setSubmitError("Sepette çözülmesi gereken sorunlar var; lütfen yukarıdaki uyarıları kontrol et.");
      issuesSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      return;
    }
    if (missingAddress) {
      addressSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      const focusable = addressSectionRef.current?.querySelector<HTMLElement>(
        "input, button, textarea, select"
      );
      if (focusable) focusable.focus();
      else addressSectionRef.current?.focus();
      return;
    }
    if (couponError) {
      setSubmitError("Geçersiz kupon kodunu kaldır veya düzelt.");
      couponSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      document.getElementById(couponInputId)?.focus();
      return;
    }
    if (missingConsent) {
      consentSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      document.getElementById(consentId)?.focus();
      return;
    }

    createOrder.mutate(
      {
        items: cartLines,
        address_id: hasPhysical ? selectedAddr : undefined,
        coupon_code: couponCode || undefined,
      },
      {
        onSuccess: (order) => {
          if (order.redirect_url) {
            window.location.href = order.redirect_url; // iyzico hosted checkout (3DS)
            return;
          }
          removeSelected();
          toast.success("Siparişin alındı!");
          navigate(ROUTES.orders);
        },
        onError: (err: unknown) => {
          const detail =
            (err as { response?: { data?: { detail?: string } } })?.response?.data
              ?.detail ?? "Sipariş oluşturulamadı";
          setSubmitError(detail);
          toast.error(detail);
        },
      }
    );
  }

  const itemCount = selectedItems.reduce((s, i) => s + i.quantity, 0);
  const shippingFree = validation ? Number(validation.shipping_fee) === 0 : false;

  return (
    <StoreLayout title="Ödeme" minimalHeader>
      <Seo title="Ödeme, Mağaza" noindex />
      <div className="mx-auto max-w-[1464px] px-4 py-6 md:px-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          {/* ── SOL KOLON ── */}
          <div className="space-y-5">
            {/* Sepetimdeki ürünler (katlanır) */}
            <CartItemsSection
              itemCount={itemCount}
              selectedItems={selectedItems}
              total={validation?.total}
              isLoading={isLoading}
            />

            {/* Teslimat (yalnız fiziksel ürün varsa) */}
            {hasPhysical && (
              <div ref={addressSectionRef} tabIndex={-1} className="outline-none">
                <Section title="Teslimat Adresi">
                  <div className="space-y-3">
                    <div
                      className={`rounded-xl border-2 p-3 transition-colors ${
                        activeAddressError ? "border-rose-400" : "border-marka-mid"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-marka-metin-hover ">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full border-[5px] border-marka " />
                        Adrese teslim edilsin
                      </div>
                      <div className="mt-3 pl-6">
                        {addresses && addresses.length > 0 ? (
                          <div className="space-y-2">
                            {addresses.map((a) => (
                              <label
                                key={a.id}
                                className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${
                                  selectedAddr === a.id
                                    ? "border-marka-mid bg-marka-soft/50 "
                                    : "border-slate-200 "
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="address"
                                  checked={selectedAddr === a.id}
                                  onChange={() => {
                                    setAddressId(a.id);
                                    setAddressError(undefined);
                                  }}
                                  className="mt-1 accent-marka"
                                />
                                <div>
                                  <p className="text-sm font-medium text-slate-800 ">{a.title}</p>
                                  {(a.recipient_name || a.phone) && (
                                    <p className="text-sm text-slate-600 ">
                                      {[a.recipient_name, a.phone].filter(Boolean).join(" · ")}
                                    </p>
                                  )}
                                  <p className="text-sm text-slate-500 ">{a.address_line}</p>
                                </div>
                              </label>
                            ))}
                            <Link
                              to={ROUTES.addresses}
                              className="inline-block pt-1 text-xs font-medium text-marka-metin hover:underline "
                            >
                              Adreslerimi yönet →
                            </Link>
                          </div>
                        ) : (
                          <NewAddressForm
                            onCreated={(id) => {
                              setAddressId(id);
                              setAddressError(undefined);
                            }}
                          />
                        )}
                      </div>
                    </div>

                    {activeAddressError && (
                      <p
                        role="alert"
                        className="flex items-start gap-1.5 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600"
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
                        <span>{activeAddressError}</span>
                      </p>
                    )}
                  </div>
                </Section>
              </div>
            )}

            {/* Sözleşmeler ve Formlar */}
            <Section title="Sözleşmeler ve Formlar">
              <div className="space-y-3">
                <Collapsible title="Ön Bilgilendirme Formu">
                  {validation && (
                    <PreInfoForm validation={validation} hasPhysical={hasPhysical} />
                  )}
                </Collapsible>
                <Collapsible title="Mesafeli Satış Sözleşmesi">
                  <LegalPreview docId="distance-sales" />
                  <Link
                    to={ROUTES.distanceSales}
                    target="_blank"
                    className="mt-2 inline-block text-xs font-medium text-marka-metin hover:underline "
                  >
                    Tümünü oku →
                  </Link>
                </Collapsible>
              </div>
            </Section>
          </div>

          {/* ── SAĞ KOLON (sticky) ── */}
          <aside className="h-fit space-y-3 lg:sticky lg:top-24">
            <div className="flex items-center justify-end gap-1.5 text-xs font-medium text-emerald-600 ">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              SSL ile güvenli ödeme
            </div>

            <div className="rounded-2xl border border-slate-200 p-5 ">
              <h2 className="text-base font-semibold text-slate-900 ">Sipariş Özeti</h2>

              {isLoading ? (
                <div
                  role="status"
                  aria-live="polite"
                  aria-label="Sipariş özeti hesaplanıyor"
                  className="mt-4 space-y-2.5"
                >
                  <div className="flex h-5 items-center justify-between">
                    <span className="h-3.5 w-20 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                    <span className="h-3.5 w-16 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                  </div>
                  <div className="flex h-5 items-center justify-between">
                    <span className="h-3.5 w-24 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                    <span className="h-3.5 w-14 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                    <span className="h-4 w-16 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                    <span className="h-7 w-24 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
                  </div>
                </div>
              ) : validationError || !validation ? (
                <p
                  role="alert"
                  className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600"
                >
                  Sipariş özeti hesaplanamadı. Lütfen sayfayı yenileyip tekrar dene.
                </p>
              ) : (
                <>
                  <div className="mt-4 space-y-2.5 text-sm">
                    <Row label="Ara toplam" value={formatTL(validation.subtotal)} />
                    {discount > 0 && (
                      <Row
                        label={`İndirim${validation.coupon_code ? ` (${validation.coupon_code})` : ""}`}
                        value={`−${formatTL(validation.discount)}`}
                        accent="emerald"
                      />
                    )}
                    {hasPhysical && (
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 ">Kargo Tutarı</span>
                        <span className="flex items-center gap-2">
                          {shippingFree ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-600 ">
                              Bedava
                            </span>
                          ) : (
                            <span className="font-medium text-slate-900 ">
                              {formatTL(validation.shipping_fee)}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-slate-200 pt-3 ">
                      <span className="font-semibold text-slate-700 ">Toplam</span>
                      <span className="text-xl font-semibold tabular-nums text-marka-metin ">
                        {formatTL(validation.total)}
                      </span>
                    </div>
                  </div>

                  {validation.issues.length > 0 && (
                    <ul
                      ref={issuesSectionRef}
                      role="alert"
                      className="mt-3 space-y-1 rounded-lg bg-rose-50 p-3 text-xs text-rose-600 "
                    >
                      {validation.issues.map((iss, i) => (
                        <li key={i}>• {iss}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {/* Kupon */}
              <div ref={couponSectionRef}>
                <CouponBox
                  inputId={couponInputId}
                  couponCode={couponCode}
                  couponError={couponError}
                  couponInput={couponInput}
                  setCouponInput={(val) => {
                    setCouponInput(val);
                    setSubmitError(undefined);
                  }}
                  onApply={() => {
                    setSubmitError(undefined);
                    setCoupon(couponInput.trim());
                  }}
                  onClear={() => {
                    setSubmitError(undefined);
                    setCoupon(null);
                    setCouponInput("");
                  }}
                />
              </div>

              {/* Onay kutusu (NN/g: sözleşme onayı her zaman checkbox, asla toggle değil) */}
              <div ref={consentSectionRef}>
                <CheckboxField
                  id={consentId}
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked) {
                      setConsentError(undefined);
                      setSubmitError(undefined);
                    }
                  }}
                  error={consentError}
                  wrapperClassName="mt-4"
                  label={
                    <span className="text-xs leading-relaxed text-slate-600">
                      <Link
                        to={ROUTES.distanceSales}
                        target="_blank"
                        className="font-medium text-marka-metin hover:underline"
                      >
                        Ön Bilgilendirme Koşulları
                      </Link>
                      &apos;nı ve{" "}
                      <Link
                        to={ROUTES.distanceSales}
                        target="_blank"
                        className="font-medium text-marka-metin hover:underline"
                      >
                        Mesafeli Satış Sözleşmesi
                      </Link>
                      &apos;ni okudum, onaylıyorum.
                    </span>
                  }
                />
              </div>

              {blockedBranches.length > 0 && (
                <div ref={blockedSectionRef}>
                  {blockedBranches.map((branch) => (
                    <PaymentBranchNotice key={branch} branch={branch} className="mt-4" />
                  ))}
                </div>
              )}

              {submitError && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600"
                >
                  {submitError}
                </p>
              )}

              <button
                type="button"
                onClick={placeOrder}
                disabled={createOrder.isPending}
                className="mt-4 min-h-[48px] w-full rounded-xl bg-marka py-3 text-sm font-semibold text-marka-fg transition-colors hover:bg-marka-hover disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 "
              >
                {createOrder.isPending ? "İşleniyor…" : "Ödeme Yap"}
              </button>

              <p className="mt-2.5 text-center text-[11px] leading-relaxed text-slate-400 ">
                iyzico ile güvenli ödeme. Kart bilgilerin bir sonraki güvenli adımda alınır; biz saklamayız.
              </p>
            </div>
          </aside>
        </div>
      </div>

    </StoreLayout>
  );
}

/* ── Yardımcı bileşenler ── */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 p-5 ">
      <h2 className="mb-4 text-base font-semibold text-slate-900 ">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: "emerald" }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500 ">{label}</span>
      <span
        className={
          accent === "emerald"
            ? "font-medium text-emerald-600 "
            : "font-medium text-slate-900 "
        }
      >
        {value}
      </span>
    </div>
  );
}

function Collapsible({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="rounded-xl border border-slate-200 ">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-800 "
      >
        {title}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
          className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id={panelId} className="border-t border-slate-200 p-4 ">
          {children}
        </div>
      )}
    </div>
  );
}

function CartItemsSection({
  itemCount,
  selectedItems,
  total,
  isLoading,
}: {
  itemCount: number;
  selectedItems: ReturnType<typeof useCartStore.getState>["items"];
  total?: string | number;
  isLoading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className="rounded-2xl border border-slate-200 p-5 ">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-slate-900 ">
            Sepetimdeki Ürünler ({itemCount})
          </span>
          {!open && (
            <span className="mt-0.5 block text-sm font-semibold tabular-nums text-marka-metin">
              {total != null ? (
                formatTL(total)
              ) : isLoading ? (
                <span
                  aria-hidden
                  className="inline-block h-4 w-20 rounded bg-slate-200 align-middle animate-pulse motion-reduce:animate-none"
                />
              ) : null}
            </span>
          )}
        </div>
        <span className="flex shrink-0 items-center gap-2">
          {!open && (
            <span className="flex -space-x-2">
              {selectedItems.slice(0, 4).map((i) => (
                <span
                  key={i.product_id}
                  className="h-9 w-9 overflow-hidden rounded-full border-2 border-white bg-slate-100 "
                >
                  {i.cover_url && <img src={i.cover_url} alt="" className="h-full w-full object-cover" />}
                </span>
              ))}
            </span>
          )}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
            className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      {open && (
        <div id={panelId} className="mt-4 divide-y divide-slate-200 ">
          {selectedItems.map((i) => (
            <div key={i.product_id} className="flex items-center gap-3 py-3">
              <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-slate-100 ">
                {i.cover_url && <img src={i.cover_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <span className="line-clamp-2 flex-1 text-sm text-slate-700 ">
                {i.title}
              </span>
              <span className="text-sm text-slate-400">×{i.quantity}</span>
              <span className="w-24 text-right text-sm font-semibold tabular-nums text-slate-900 ">
                {formatTL(Number(i.price) * i.quantity)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PreInfoForm({
  validation,
  hasPhysical,
}: {
  validation: import("@/types").CartValidateOut;
  hasPhysical: boolean;
}) {
  const { data: deliveryInfo } = useDeliveryInfo(hasPhysical);
  const fact = "flex justify-between gap-4 py-1.5 text-xs";
  return (
    <div className="text-xs leading-relaxed text-slate-600 ">
      <dl className="divide-y divide-slate-200 ">
        <div className={fact}>
          <dt className="text-slate-400">Satıcı</dt>
          <dd className="text-right font-medium text-slate-700 ">{OPERATOR.entity}</dd>
        </div>
        <div className="py-1.5">
          <dt className="text-slate-400">Sipariş konusu</dt>
          <dd className="mt-1 space-y-0.5">
            {validation.items.map((it) => (
              <div key={it.id} className="flex justify-between gap-4">
                <span className="text-slate-600 ">
                  {it.title} × {it.quantity}
                </span>
                <span className="shrink-0 text-slate-500">
                  {formatTL(Number(it.unit_price) * it.quantity)}
                </span>
              </div>
            ))}
          </dd>
        </div>
        <div className={fact}>
          <dt className="text-slate-400">Ara toplam</dt>
          <dd className="font-medium text-slate-700 ">{formatTL(validation.subtotal)}</dd>
        </div>
        {Number(validation.discount) > 0 && (
          <div className={fact}>
            <dt className="text-slate-400">İndirim</dt>
            <dd className="font-medium text-emerald-600 ">−{formatTL(validation.discount)}</dd>
          </div>
        )}
        {hasPhysical && (
          <div className={fact}>
            <dt className="text-slate-400">Kargo</dt>
            <dd className="font-medium text-slate-700 ">
              {Number(validation.shipping_fee) === 0 ? "Ücretsiz" : formatTL(validation.shipping_fee)}
            </dd>
          </div>
        )}
        <div className={fact}>
          <dt className="text-slate-400">Toplam</dt>
          <dd className="font-semibold text-slate-900 ">{formatTL(validation.total)}</dd>
        </div>
        <div className={fact}>
          <dt className="text-slate-400">Ödeme aracı</dt>
          <dd className="font-medium text-slate-700 ">iyzico (kredi/banka kartı)</dd>
        </div>
        <div className={fact}>
          <dt className="text-slate-400">Teslimat</dt>
          <dd className="text-right font-medium text-slate-700 ">
            {hasPhysical
              ? deliveryInfo
                ? "Hızlı Teslimat · adrese teslimat"
                : `Adrese teslimat · tahmini ${estimateDelivery("PHYSICAL")}`
              : "Dijital, ödeme onayında anında erişim"}
          </dd>
        </div>
        <div className="py-1.5">
          <dt className="text-slate-400">Cayma hakkı</dt>
          <dd className="mt-1 text-slate-600 ">
            {hasPhysical
              ? "Fiziksel ürünlerde teslimden itibaren 14 gün içinde cayma hakkı; dijital içeriklerde erişim sonrası cayma istisnası geçerlidir."
              : "Dijital içeriklerde erişim sağlandıktan sonra cayma hakkı kullanılamaz (Mesafeli Sözleşmeler Yönetmeliği m.15/1-ğ)."}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] text-slate-400">
        İade ve şikayet için{" "}
        <Link to={ROUTES.refundPolicy} target="_blank" className="text-marka-metin hover:underline ">
          İptal ve İade Politikası
        </Link>{" "}
        · {OPERATOR.email}
      </p>
    </div>
  );
}

function LegalPreview({ docId }: { docId: "distance-sales" }) {
  const doc = getLegalDoc(docId);
  return (
    <div className="max-h-60 overflow-y-auto rounded-lg bg-slate-50 p-4 text-xs leading-relaxed text-slate-600 ">
      {doc.sections.slice(0, 4).map((s) => (
        <div key={s.id} className="mb-3 last:mb-0">
          <p className="font-semibold text-slate-700 ">{s.heading}</p>
          {s.blocks.map((b, i) =>
            b.type === "p" ? (
              <p key={i} className="mt-1">
                {b.text}
              </p>
            ) : (
              <ul key={i} className="mt-1 list-disc space-y-0.5 pl-4">
                {b.items.map((it, j) => (
                  <li key={j}>{it}</li>
                ))}
              </ul>
            )
          )}
        </div>
      ))}
    </div>
  );
}

function CouponBox({
  inputId,
  couponCode,
  couponError,
  couponInput,
  setCouponInput,
  onApply,
  onClear,
}: {
  inputId: string;
  couponCode: string | null;
  couponError: string | null;
  couponInput: string;
  setCouponInput: (v: string) => void;
  onApply: () => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(!!couponCode);
  const [localError, setLocalError] = useState<string | undefined>(undefined);
  const isOpen = open || Boolean(couponError);

  const handleApply = () => {
    if (!couponInput.trim()) {
      setLocalError("Lütfen bir kupon kodu girin.");
      document.getElementById(inputId)?.focus();
      return;
    }
    setLocalError(undefined);
    onApply();
  };

  return (
    <div className="mt-4 border-t border-slate-200 pt-4 ">
      {couponCode && !couponError ? (
        <div
          role="status"
          className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm "
        >
          <span className="flex items-center gap-2 font-medium text-emerald-700 ">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{couponCode} uygulandı</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setLocalError(undefined);
              onClear();
            }}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-rose-600"
          >
            Kaldır
          </button>
        </div>
      ) : isOpen ? (
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <OutlinedInput
              id={inputId}
              label="Kupon kodu"
              value={couponInput}
              onChange={(e) => {
                setCouponInput(e.target.value.toUpperCase());
                setLocalError(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApply();
                }
              }}
              placeholder="Örn. ETUDYA10"
              autoComplete="off"
              error={localError ?? couponError ?? undefined}
              wrapperClassName="min-w-0 flex-1"
              className="uppercase"
            />
            <button
              type="button"
              onClick={handleApply}
              className="h-[58px] shrink-0 rounded-xl bg-marka px-4 text-sm font-semibold text-marka-fg transition-colors hover:bg-marka-hover"
            >
              Uygula
            </button>
          </div>
          {couponCode && couponError && (
            <button
              type="button"
              onClick={() => {
                setLocalError(undefined);
                onClear();
              }}
              className="text-xs font-medium text-slate-500 hover:text-rose-600 hover:underline"
            >
              Kuponu kaldır
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-marka-metin hover:underline "
        >
          İndirim kodu kullan
        </button>
      )}
    </div>
  );
}

/** Kayıtlı adres yokken checkout içinde tam adres formu — ortak AddressForm
 *  (haritadan konum, il/ilçe, alıcı adı + telefon; teslimat bölgesi kontrolü
 *  pin'den beslendiği için konum burada da seçilebilmeli). */
function NewAddressForm({ onCreated }: { onCreated: (id: number) => void }) {
  const add = useAddAddress();

  return (
    <div className="rounded-xl border border-slate-200 p-1 ">
      <p className="px-3 pt-3 text-sm text-slate-500">Kayıtlı adresin yok. Yeni ekle:</p>
      <AddressForm
        pending={add.isPending}
        submitLabel="Adresi kaydet"
        hideDefaultToggle
        onSubmit={(payload) =>
          add.mutate(
            { ...payload, is_default: true },
            {
              onSuccess: (created) => {
                onCreated(created.id);
                toast.success("Adres eklendi");
              },
              onError: () => toast.error("Adres kaydedilemedi"),
            }
          )
        }
      />
    </div>
  );
}
