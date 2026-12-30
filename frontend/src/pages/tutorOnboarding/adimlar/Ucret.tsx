import { OnayKutusu } from "@/components/form/alanlar";
import { OutlinedInput } from "@/components/ui/FormFields";
import { useTutorPriceHistogram } from "@/hooks/useTutorSearch";

import { UCRET_EN_AZ, UCRET_EN_COK } from "../sozlesme";
import type { AdimProps } from "./ortak";

/** Medyan — ortalama yerine, birkaç uç fiyatın rakamı bozmaması için. */
function medyan(sayilar: number[]): number | null {
  if (!sayilar.length) return null;
  const s = [...sayilar].sort((a, b) => a - b);
  const orta = Math.floor(s.length / 2);
  return s.length % 2 ? s[orta] : Math.round((s[orta - 1] + s[orta]) / 2);
}

/**
 * Adım 5 — saatlik ücret ve ilk ders kararı.
 *
 * Aynı dersi veren eğitmenlerin fiyat medyanı gösterilir. Fiyat, yeni bir
 * eğitmenin en zorlandığı karar; hiçbir referans vermeden sormak ya çok düşük
 * (emeğini ucuzlatır) ya çok yüksek (hiç talep almaz) fiyata yol açıyor.
 *
 * Rakam ancak arkasında yeterli veri varsa gösterilir — iki eğitmenin
 * fiyatından "piyasa" üretmek yanıltıcı olurdu.
 */
const YETERLI_ORNEK = 4;

export function AdimUcret({ d, guncelle, odakla, hata }: AdimProps) {
  const ders = d.subjects[0];
  const { data: fiyatlar } = useTutorPriceHistogram(
    { subject: ders ? [ders] : undefined },
    !!ders,
  );

  const ortanca =
    fiyatlar && fiyatlar.length >= YETERLI_ORNEK ? medyan(fiyatlar) : null;

  return (
    <div className="space-y-7">
      <OutlinedInput
        data-alan="ucret"
        label="Saatlik ücret (₺)"
        helper={
          ortanca != null
            ? `${ders} veren öğretmenlerin ortanca ücreti ${ortanca} ₺. ${UCRET_EN_AZ}–${UCRET_EN_COK} ₺ aralığında bir değer yaz.`
            : `${UCRET_EN_AZ}–${UCRET_EN_COK} ₺ aralığında bir değer yaz.`
        }
        error={hata ?? undefined}
        type="text"
        inputMode="decimal"
        value={d.hourlyRate}
        onChange={(e) =>
          guncelle({ hourlyRate: e.target.value.replace(/[^\d.,]/g, "") })
        }
        maxLength={7}
        autoFocus={odakla}
        placeholder="400"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />

      <div className="border-t border-slate-200 pt-6">
        <OnayKutusu
          ad="ilkDersUcretsiz"
          isaretli={d.firstLessonFree}
          onChange={(v) => guncelle({ firstLessonFree: v })}
        >
          <span className="font-medium text-slate-800">
            İlk dersi ücretsiz vereceğim
          </span>
          <br />
          Henüz yorumu olmayan yeni bir ilanda ilk öğrenciyi bulmayı
          kolaylaştırır. İstediğin zaman kapatabilirsin.
        </OnayKutusu>
      </div>
    </div>
  );
}
