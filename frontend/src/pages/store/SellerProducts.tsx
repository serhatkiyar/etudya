import { type FormEvent, useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DashboardShell } from "@/components/DashboardShell";
import { OutlinedInput, OutlinedTextarea } from "@/components/ui/FormFields";
import { TUTOR_NAV } from "@/lib/nav";
import { Seo } from "@/components/Seo";
import { formatTL } from "@/lib/money";
import { getErrorMessage } from "@/lib/errors";
import {
  createSellerProduct,
  deleteSellerProduct,
  updateSellerProduct,
  uploadSellerAsset,
  uploadSellerCover,
} from "@/api/store";
import {
  useSellerProducts,
  useSellerEarnings,
  useInvalidateSellerStore,
} from "@/hooks/useStore";
import { toast } from "@/store/toastStore";
import { yuzdedenOran } from "@/lib/tax";
import type { ProductSearchOut, SellerProductStat } from "@/types";

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Onay bekliyor",
  ACTIVE: "Yayında",
  HIDDEN: "Gizli",
  DRAFT: "Taslak",
};

export default function SellerProducts() {
  const { data: products, isLoading } = useSellerProducts();
  const { data: earnings } = useSellerEarnings();
  const invalidate = useInvalidateSellerStore();
  const [showForm, setShowForm] = useState(false);

  const statByProduct = new Map<number, SellerProductStat>();
  for (const s of earnings?.products ?? []) {
    if (s.product_id != null) statByProduct.set(s.product_id, s);
  }

  return (
    <DashboardShell title="Dijital Ürünlerim" navItems={TUTOR_NAV}>
      <Seo title="Dijital Ürünlerim" noindex />
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 ">
              Dijital Ürünlerim
            </h1>
            <p className="mt-1 text-sm text-slate-500 ">
              Ders notu, PDF ve çözüm paketlerini mağazada sat. Ürünler admin
              onayından sonra yayına girer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              showForm
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-marka text-marka-fg hover:bg-marka-hover"
            }`}
          >
            {showForm ? "Kapat" : "Yeni ürün"}
          </button>
        </div>

        {showForm && (
          <NewProductForm
            onDone={() => {
              setShowForm(false);
              invalidate();
            }}
          />
        )}

        {earnings && earnings.total_units > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <EarningStat label="Net kazanç" value={formatTL(earnings.total_earnings)} accent />
            <EarningStat label="Ciro" value={formatTL(earnings.total_gross)} />
            <EarningStat label="Satılan adet" value={String(earnings.total_units)} />
            <EarningStat label="Sipariş" value={String(earnings.total_orders)} />
          </div>
        )}

        <div className="mt-6 space-y-3">
          {isLoading ? (
            <p className="text-sm text-slate-400">Yükleniyor…</p>
          ) : products && products.length > 0 ? (
            products.map((p) => (
              <SellerRow key={p.id} product={p} stat={statByProduct.get(p.id)} onChange={invalidate} />
            ))
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">
              Henüz ürünün yok.
            </p>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}

function EarningStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 ">
      <p className="text-xs text-slate-500 ">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${accent ? "text-marka-metin " : "text-slate-900 "}`}>
        {value}
      </p>
    </div>
  );
}

interface ProductFieldErrors {
  title?: string;
  price?: string;
  taxPercent?: string;
}

function NewProductForm({ onDone }: { onDone: () => void }) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-description`;
  const priceId = `${uid}-price`;
  const taxId = `${uid}-tax`;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  // KDV oranı: formda yüzde, istekte oran (bkz. lib/tax.ts). Dijital ürün de
  // fatura satırıdır; varsayılan oran YOKTUR, satıcı kendi ürününü beyan eder.
  const [taxPercent, setTaxPercent] = useState("");
  const [errors, setErrors] = useState<ProductFieldErrors>({});

  const create = useMutation({
    mutationFn: (payload: {
      title: string;
      description: string | null;
      price: string;
      tax_rate: string;
    }) => createSellerProduct(payload),
    onSuccess: () => {
      toast.success("Ürün oluşturuldu. Kapak + dosya yükleyip yayına gönder.");
      onDone();
    },
    onError: (err: unknown) =>
      toast.error(getErrorMessage(err, "Ürün oluşturulamadı.")),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: ProductFieldErrors = {};
    let firstFocusId: string | null = null;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextErrors.title = "Ürün adı zorunludur.";
      firstFocusId ??= titleId;
    }

    const normalizedPrice = price.trim().replace(",", ".");
    const numericPrice = Number(normalizedPrice);
    if (!normalizedPrice) {
      nextErrors.price = "Fiyat zorunludur.";
      firstFocusId ??= priceId;
    } else if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      nextErrors.price = "Geçerli bir pozitif fiyat girin (ör. 149,90).";
      firstFocusId ??= priceId;
    }

    const oran = yuzdedenOran(taxPercent);
    if (!oran.ok) {
      nextErrors.taxPercent = oran.hata ?? "KDV oranı geçersiz.";
      firstFocusId ??= taxId;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (firstFocusId) document.getElementById(firstFocusId)?.focus();
      return;
    }

    create.mutate({
      title: trimmedTitle,
      description: description.trim() || null,
      price: normalizedPrice,
      tax_rate: oran.oran,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <OutlinedInput
        id={titleId}
        label="Ürün adı"
        required
        maxLength={200}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
        }}
        placeholder="Örn. TYT Matematik Ders Notları PDF"
        error={errors.title}
      />

      <OutlinedTextarea
        id={descId}
        label="Açıklama"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="İçerik kapsamı, sayfa sayısı ve hedef kitle (opsiyonel)"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <OutlinedInput
          id={priceId}
          label="Fiyat (TL)"
          required
          inputMode="decimal"
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
            if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
          }}
          placeholder="Örn. 149,90"
          helper="Fiyatın KDV dahil olduğu varsayılır."
          error={errors.price}
        />

        <OutlinedInput
          id={taxId}
          label="KDV oranı (%)"
          required
          inputMode="decimal"
          value={taxPercent}
          onChange={(e) => {
            setTaxPercent(e.target.value);
            if (errors.taxPercent)
              setErrors((prev) => ({ ...prev, taxPercent: undefined }));
          }}
          placeholder="Örn. 20"
          helper="Yüzde olarak yazın (0–99). Varsayılan oran yoktur."
          error={errors.taxPercent}
        />
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={create.isPending}
          className="rounded-xl bg-marka px-5 py-2.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {create.isPending ? "Oluşturuluyor…" : "Oluştur"}
        </button>
      </div>
    </form>
  );
}

function SellerRow({
  product,
  stat,
  onChange,
}: {
  product: ProductSearchOut;
  stat?: SellerProductStat;
  onChange: () => void;
}) {
  const cover = useMutation({
    mutationFn: (file: File) => uploadSellerCover(product.id, file),
    onSuccess: () => {
      toast.success("Kapak yüklendi");
      onChange();
    },
  });
  const asset = useMutation({
    mutationFn: (file: File) => uploadSellerAsset(product.id, file),
    onSuccess: () => {
      toast.success("Dosya yüklendi");
      onChange();
    },
    onError: () => toast.error("Dosya yüklenemedi"),
  });
  const submit = useMutation({
    mutationFn: () => updateSellerProduct(product.id, { status: "PENDING" }),
    onSuccess: () => {
      toast.success("Onaya gönderildi");
      onChange();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteSellerProduct(product.id),
    onSuccess: () => {
      toast.success("Ürün silindi");
      onChange();
    },
  });

  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3 ">
      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100 ">
        {product.cover_url && (
          <img src={product.cover_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium text-slate-800 ">
          {product.title}
        </p>
        <p className="text-sm text-slate-500">{formatTL(product.price)}</p>
        <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 ">
          {STATUS_LABEL[product.status ?? ""] ?? product.status}
        </span>
        {stat && stat.units_sold > 0 && (
          <p className="mt-1.5 text-xs text-slate-500 ">
            {stat.units_sold} adet satıldı ·{" "}
            <span className="font-medium text-marka-metin ">
              {formatTL(stat.earnings)}
            </span>{" "}
            kazanç
          </p>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5 text-xs">
        <label className="cursor-pointer rounded px-1 font-medium text-slate-600 hover:underline focus-within:ring-2 focus-within:ring-marka-focus">
          Kapak
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && cover.mutate(e.target.files[0])}
          />
        </label>
        <label className="cursor-pointer rounded px-1 font-medium text-slate-600 hover:underline focus-within:ring-2 focus-within:ring-marka-focus">
          Dosya
          <input
            type="file"
            className="sr-only"
            onChange={(e) => e.target.files?.[0] && asset.mutate(e.target.files[0])}
          />
        </label>
        <button
          type="button"
          onClick={() => submit.mutate()}
          className="font-medium text-emerald-600 hover:underline"
        >
          Onaya gönder
        </button>
        <button
          type="button"
          onClick={() => remove.mutate()}
          className="font-medium text-rose-500 hover:underline"
        >
          Sil
        </button>
      </div>
    </div>
  );
}
