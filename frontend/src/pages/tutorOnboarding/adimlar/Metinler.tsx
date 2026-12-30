import { OutlinedInput, OutlinedTextarea } from "@/components/ui/FormFields";
import { BASLIK_EN_AZ_KELIME, kelimeSay, kelimeSayaci } from "@/lib/metin";

import {
  HAKKINDA_EN_AZ_KELIME,
  YONTEM_EN_AZ_KELIME,
} from "../sozlesme";
import type { AdimProps } from "./ortak";

/**
 * Uzun metin adımları: başlık, yöntem, kendini anlatma.
 *
 * Üçünün ortak yanı canlı kelime sayacı. Kullanıcı "yeterince yazdım mı"
 * sorusunun cevabını göndermeden ÖNCE görüyor — bunu 422 ile öğrenmesi,
 * yazdığı metni kaybetmesine ve akıştan düşmesine yol açıyordu.
 */

export function AdimBaslik({ d, guncelle, odakla, hata }: AdimProps) {
  const sayi = kelimeSay(d.headline);
  const ipucu =
    sayi >= BASLIK_EN_AZ_KELIME
      ? `${sayi} sözcük · Yayına göndermek için yeterli.`
      : `${sayi} sözcük · Yayına göndermek için en az ${BASLIK_EN_AZ_KELIME} sözcük gerekir. Branşını, seviyeni ve deneyimini ekle.`;

  return (
    <OutlinedTextarea
      data-alan="baslik"
      label="İlan başlığı"
      helper={ipucu}
      error={hata ?? undefined}
      value={d.headline}
      onChange={(e) => guncelle({ headline: e.target.value })}
      rows={3}
      maxLength={255}
      autoFocus={odakla}
      placeholder="Örnek: Lise ve üniversite hazırlık öğrencilerine sekiz yıldır birebir ders veren mühendislik mezunu"
    />
  );
}

export function AdimYontem({ d, guncelle, odakla, hata }: AdimProps) {
  const sayac = kelimeSayaci(d.lessonInfo, YONTEM_EN_AZ_KELIME);
  return (
    <OutlinedTextarea
      data-alan="yontem"
      label="Dersin işleyişi"
      helper={sayac.metin}
      error={hata ?? undefined}
      value={d.lessonInfo}
      onChange={(e) => guncelle({ lessonInfo: e.target.value })}
      rows={8}
      maxLength={2000}
      autoFocus={odakla}
      placeholder="İlk derste öğrencinin seviyesini nasıl ölçüyorsun, hangi kaynakları kullanıyorsun, ders sonrası ödev veriyor musun?"
    />
  );
}

export function AdimHakkinda({ d, guncelle, odakla, hata }: AdimProps) {
  const sayac = kelimeSayaci(d.bio, HAKKINDA_EN_AZ_KELIME);
  return (
    <OutlinedTextarea
      data-alan="hakkinda"
      label="Hakkında"
      helper={sayac.metin}
      error={hata ?? undefined}
      value={d.bio}
      onChange={(e) => guncelle({ bio: e.target.value })}
      rows={8}
      maxLength={2000}
      autoFocus={odakla}
      placeholder="Nerede okudun, kaç yıldır ders veriyorsun, öğrencilerinle hangi sonuçları aldın?"
    />
  );
}

/**
 * Fotoğraf adımının altındaki opsiyonel tanıtım videosu.
 *
 * Ayrı bir adım yapılmadı: video ekleyen eğitmen azınlık, herkese ayrı bir
 * ekran göstermek akışı uzatırdı.
 */
export function TanitimVideosu({ d, guncelle, hata }: AdimProps) {
  return (
    <OutlinedInput
      data-alan="video"
      label="Tanıtım videosu"
      helper="İsteğe bağlı. Yalnız YouTube veya Vimeo bağlantısı."
      error={hata ?? undefined}
      type="url"
      inputMode="url"
      value={d.introVideoUrl}
      onChange={(e) => guncelle({ introVideoUrl: e.target.value })}
      maxLength={500}
      placeholder="https://youtube.com/watch?v=..."
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
    />
  );
}
