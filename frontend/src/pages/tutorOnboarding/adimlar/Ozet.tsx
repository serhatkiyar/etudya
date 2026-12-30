import { PlainButton } from "@/components/ui/PlainButton";
import { TeachingMode } from "@/types";

import {
  ADIMLAR,
  ZORUNLU_YAYIN_ANAHTARLARI,
  adimIndeksi,
  eksikler,
} from "../sozlesme";
import type { AdimProps } from "./ortak";

const SEKIL_ADI: Record<TeachingMode, string> = {
  [TeachingMode.ONLINE]: "Uzaktan",
  [TeachingMode.IN_PERSON]: "Yüz yüze",
  [TeachingMode.BOTH]: "Uzaktan ve yüz yüze",
};

function Satir({
  etiket,
  deger,
  adim,
  gitAdim,
  cokSatir = false,
}: {
  etiket: string;
  deger: string;
  adim: number;
  gitAdim: (n: number) => void;
  cokSatir?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-slate-200 py-3.5">
      <div className="min-w-0">
        <span className="block text-[13px] text-slate-400">{etiket}</span>
        <span
          className={`mt-0.5 block text-[15px] text-slate-800 ${
            cokSatir ? "line-clamp-2 whitespace-pre-line" : "truncate"
          }`}
        >
          {deger || "-"}
        </span>
      </div>
      <PlainButton
        onClick={() => gitAdim(adim)}
        className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-[13px] font-medium text-marka-metin underline underline-offset-4 transition hover:text-marka-metin-hover"
      >
        Düzenle
      </PlainButton>
    </div>
  );
}

/**
 * Adım 9 — son gözden geçirme.
 *
 * Yayını kesen zorunlu eksikler ile yumuşak kalite önerileri ayrı kartlarda
 * gösterilir ve her madde kendi adımına bağlanır. Sunucu yine tek otorite;
 * bu ekran "hangi adıma dönmem gerekiyor" sorusunu göndermeden önce yanıtlar.
 */
export function AdimOzet({ d, dis, gitAdim }: AdimProps) {
  const tumEksikler = eksikler(d, dis);

  const zorunluEksikler = tumEksikler.filter((e) =>
    ZORUNLU_YAYIN_ANAHTARLARI.has(ADIMLAR[e.adim].anahtar),
  );

  const oneriler: { adim: number; mesaj: string }[] = [
    ...tumEksikler.filter(
      (e) => !ZORUNLU_YAYIN_ANAHTARLARI.has(ADIMLAR[e.adim].anahtar),
    ),
    ...(!dis.avatarUrl
      ? [
          {
            adim: adimIndeksi("fotograf"),
            mesaj:
              "Profil fotoğrafı ekleyen ilanlar belirgin biçimde daha çok tıklanır.",
          },
        ]
      : []),
    ...(!dis.telefonDogrulandi
      ? [
          {
            adim: adimIndeksi("telefon"),
            mesaj:
              "Telefonunu doğrularsan ders talebi geldiğinde SMS ile anında haber veririz.",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-8">
      {zorunluEksikler.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5">
          <p className="text-[14px] font-semibold text-rose-900">
            Zorunlu eksikler
          </p>
          <p className="mt-1 text-[13px] text-rose-700">
            Bu alanlar tamamlanmadan ilanın yayına gönderilemez.
          </p>
          <ul className="mt-3 space-y-2.5">
            {zorunluEksikler.map((e) => (
              <li
                key={e.adim}
                className="flex items-start justify-between gap-4"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold uppercase tracking-wide text-rose-700">
                    {ADIMLAR[e.adim].kisaAd}
                  </span>
                  <span className="mt-0.5 block text-[14px] leading-relaxed text-rose-900">
                    {e.mesaj}
                  </span>
                </span>
                <PlainButton
                  onClick={() => gitAdim(e.adim)}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-[13px] font-medium text-rose-900 underline underline-offset-4 transition hover:text-rose-700"
                >
                  Düzenle
                </PlainButton>
              </li>
            ))}
          </ul>
        </div>
      )}

      {oneriler.length > 0 && (
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-5">
          <p className="text-[14px] font-semibold text-amber-900">Öneriler</p>
          <p className="mt-1 text-[13px] text-amber-800/80">
            Zorunlu değil; tamamlarsan ilanın daha fazla öğrenciye ulaşır.
          </p>
          <ul className="mt-3 space-y-2.5">
            {oneriler.map((e) => (
              <li
                key={`${e.adim}-${e.mesaj}`}
                className="flex items-start justify-between gap-4"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold uppercase tracking-wide text-amber-700">
                    {ADIMLAR[e.adim].kisaAd}
                  </span>
                  <span className="mt-0.5 block text-[14px] leading-relaxed text-amber-900/90">
                    {e.mesaj}
                  </span>
                </span>
                <PlainButton
                  onClick={() => gitAdim(e.adim)}
                  className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-[13px] font-medium text-amber-900 underline underline-offset-4 transition hover:text-amber-700"
                >
                  Düzenle
                </PlainButton>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <Satir
          etiket="Dersler"
          deger={d.subjects.join(", ")}
          adim={adimIndeksi("dersler")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Başlık"
          deger={d.headline}
          adim={adimIndeksi("baslik")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Dersin işleyişi"
          deger={d.lessonInfo}
          adim={adimIndeksi("yontem")}
          gitAdim={gitAdim}
          cokSatir
        />
        <Satir
          etiket="Hakkında"
          deger={d.bio}
          adim={adimIndeksi("hakkinda")}
          gitAdim={gitAdim}
          cokSatir
        />
        <Satir
          etiket="Ders şekli"
          deger={
            d.teachingMode
              ? [SEKIL_ADI[d.teachingMode], d.district].filter(Boolean).join(" · ")
              : ""
          }
          adim={adimIndeksi("yer")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Saatlik ücret"
          deger={
            d.hourlyRate
              ? `${d.hourlyRate} ₺${d.firstLessonFree ? " · ilk ders ücretsiz" : ""}`
              : ""
          }
          adim={adimIndeksi("ucret")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Telefon"
          deger={dis.telefonDogrulandi ? "Doğrulandı" : "Doğrulanmadı"}
          adim={adimIndeksi("telefon")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Fotoğraf"
          deger={dis.avatarUrl ? "Eklendi" : "Eklenmedi"}
          adim={adimIndeksi("fotograf")}
          gitAdim={gitAdim}
        />
        <Satir
          etiket="Tanıtım videosu"
          deger={d.introVideoUrl.trim() || "Eklenmedi"}
          adim={adimIndeksi("fotograf")}
          gitAdim={gitAdim}
        />
      </div>

      <p className="text-[13px] leading-relaxed text-slate-500">
        Yayına gönderdiğinde ilanın yönetici incelemesine düşer. İnceleme
        sürerken ilanı düzenleyemezsin; onaylandığında haber vereceğiz.
      </p>
    </div>
  );
}
