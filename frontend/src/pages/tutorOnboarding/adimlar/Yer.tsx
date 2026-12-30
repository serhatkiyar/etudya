import { useState } from "react";

import { SegmentSecim } from "@/components/form/alanlar";
import { OutlinedInput, OutlinedSelect } from "@/components/ui/FormFields";
import { PlainButton } from "@/components/ui/PlainButton";
import { MapPicker } from "@/components/MapPicker";
import { ADANA_DISTRICTS } from "@/lib/districts";
import { TeachingMode } from "@/types";

import { SECILI_SEGMENT } from "../tema";

import type { AdimProps } from "./ortak";

const SEKILLER = [
  { deger: TeachingMode.ONLINE, etiket: "Uzaktan" },
  { deger: TeachingMode.IN_PERSON, etiket: "Yüz yüze" },
  { deger: TeachingMode.BOTH, etiket: "İkisi de" },
] as const;

/**
 * Adım 4 — ders şekli, ilçe ve (isteğe bağlı) harita işareti.
 *
 * Harita varsayılan olarak KAPALI geliyor. Leaflet ağır bir yük ve eğitmenlerin
 * çoğu ilçe seçmekle yetiniyor; haritayı isteyene açtırmak adımı hafifletiyor.
 */
export function AdimYer({ d, guncelle, hata, hataAlani }: AdimProps) {
  const [haritaAcik, setHaritaAcik] = useState(d.locationLat != null);
  const uzaktanSadece = d.teachingMode === TeachingMode.ONLINE;
  const ilceHatasi =
    hata && (hataAlani === "ilce" || (!hataAlani && Boolean(d.teachingMode) && !uzaktanSadece && !d.district))
      ? hata
      : undefined;

  return (
    <div className="space-y-7">
      <div data-alan="dersSekli">
        <SegmentSecim
          aktifSinif={SECILI_SEGMENT}
          etiket="Ders şekli"
          deger={d.teachingMode}
          onChange={(v) => guncelle({ teachingMode: v as TeachingMode | "" })}
          secenekler={SEKILLER}
        />
      </div>

      {!uzaktanSadece && (
        <>
          <OutlinedSelect
            data-alan="ilce"
            label="İlçen"
            helper="Öğrenciler aramada ilçeye göre öğretmen süzüyor."
            error={ilceHatasi}
            value={d.district}
            onChange={(e) => guncelle({ district: e.target.value })}
          >
            <option value="">İlçe seç</option>
            {ADANA_DISTRICTS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </OutlinedSelect>

          <OutlinedInput
            data-alan="konum"
            label="Semt veya mahalle"
            helper="İsteğe bağlı. Açık adres yazma: bu satır ilanında görünür."
            value={d.locationText}
            onChange={(e) => guncelle({ locationText: e.target.value })}
            maxLength={255}
            placeholder="Örnek: Çukurova, Toros Mahallesi"
          />

          <div>
            {haritaAcik ? (
              <>
                <MapPicker
                  initialLat={d.locationLat}
                  initialLng={d.locationLng}
                  onLocationSelect={(lat, lng) =>
                    guncelle({ locationLat: lat, locationLng: lng })
                  }
                />
                <p className="mt-2 text-[13px] text-slate-500">
                  {d.locationLat != null
                    ? "İşaret kaydedildi. Yakınındaki öğrenciler seni bulabilir; işaretin ilanında görünmez."
                    : "Haritaya dokunarak yaklaşık konumunu işaretle."}
                </p>
              </>
            ) : (
              <PlainButton
                onClick={() => setHaritaAcik(true)}
                className="text-[14px] font-medium text-marka-metin underline underline-offset-4 transition hover:text-marka-metin-hover"
              >
                Haritada işaretle (isteğe bağlı)
              </PlainButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}
