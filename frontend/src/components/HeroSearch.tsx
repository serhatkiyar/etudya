import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  SekilSelect,
  YerSelect,
  type DersSekli,
} from "@/components/AramaSecicileri";
import type { YerSecimi } from "@/lib/yerArama";
import { TeachingMode } from "@/types";
import { type CategoryKey } from "@/components/CategoryBar";
import { dersAra } from "@/lib/dersArama";
import { useSubjects } from "@/hooks/useSubjects";

/* ─── Alan başlığı deseni (Airbnb, kullanıcı kararı 8 Eyl) ──────────────
   Alan adı önce PLACEHOLDER'ın kendisiydi (`Ders "Matematik"`) ve kod bunu
   bilinçli yazmıştı. İki kusuru vardı: kullanıcı yazmaya başlayınca alanın ne
   olduğu kayboluyor, ve iki bölmeli hapta hangi kutunun ne olduğu ancak içine
   tıklayınca anlaşılıyordu. Airbnb ikisini ayırır: etiket KALICI, ipucu
   placeholder'da. Bizde eksik olan yalnız üstteki satırdı.

   `flex-1 basis-0` artık BÖLME sarmalayıcısında (eskiden input'taydı) ve bölme
   başına BİR kez geçer — `__guards__/aramaHapiIkizligi.test.ts` bunu sayıyor.

   Etiket varken girdilere `aria-label` YAZILMAZ: ikisi birlikteyken ekran
   okuyucu `aria-label`ı okur ve görünen etiket sessizce yok sayılır. */
const BOLME =
  "flex min-w-0 flex-1 basis-0 items-center gap-3 rounded-2xl py-2 transition focus-within:bg-slate-50/90 focus-within:ring-2 focus-within:ring-sky-300/70 md:rounded-full";
// 12px: ilk deneme 11px'di ve kullanıcı "yazılar küçük" dedi. Airbnb'nin alan
// başlığı da 12px — girdi metninden (15px) ayrışacak kadar küçük, okunacak
// kadar büyük.
const ETIKET = "cursor-pointer text-xs font-semibold leading-tight text-slate-700";
// `text-base md:text-[15px]`: iOS Safari 16px'ten KUCUK bir girdiye odaklaninca
// sayfayi otomatik buyutur ve kullanici elle geri kucultmek zorunda kalir.
const GIRDI =
  "w-full min-w-0 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 md:text-[15px]";

/* ─── Minimalist bölme simgeleri (20px, tek çizgi, dikkat dağıtmaz) ───── */
const DersSlotIkon = () => (
  <svg
    className="h-5 w-5 shrink-0 text-slate-400"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
    />
  </svg>
);

const SekilSlotIkon = () => (
  <svg
    className="h-5 w-5 shrink-0 text-slate-400"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5a17.92 17.92 0 0 1-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418"
    />
  </svg>
);

const YerSlotIkon = () => (
  <svg
    className="h-5 w-5 shrink-0 text-slate-400"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
    />
  </svg>
);

/* ─── arama bileşenleri: büyük (açık) + kompakt (tetikleyici) ───────────
   Landing'in beğenilen Airbnb tarzı arama hapı. Hem ana sayfa hem de
   /egitmenler & /kutuphaneler gibi arama yüzeyleri ortak kullanır:
   • BigSearch  → geniş navbar'da gösterilen tek satır arama hapı.
   • CompactSearch → daralmış navbar'da bir buton; tıklanınca geniş hali açılır. */

export const SearchIconSvg = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
  </svg>
);

/* `BigSearch` (ilçe menüsü + serbest metin) 16 Eyl 2026'da SİLİNDİ: son
   kullanıcısı `useNavSearch`tı, o da `DersArama`/`KutuphaneArama`ya geçti.
   Üç hap tasarımı yerine tek tasarım — nöbetçi `aramaHapiIkizligi`. */

/* ─── DersArama: Landing'in yeni arama hapı (kullanıcı tasarımı, 29 Ağu) ───
   Solda YAZILABİLİR ders kategorisi seçici (yazdıkça taksonomiden öneriler),
   ortada ders mekânı (Online/Yüz yüze checkbox'ları; yüz yüze → ilçe),
   sağda Ara. Serbest metin arama KALDIRILDI, kategori seçimi onun yerini
   aldı (eğitmen adıyla arama /egitmenler sayfasında yaşar). Diğer yüzeyler
   (Libraries/Marketplace) BigSearch'ü kullanmaya devam eder. */

export function DersArama({
  ders,
  dersEtiket,
  onDersChange,
  sekil,
  setSekil,
  yer,
  setYer,
  yakinimda = false,
  setYakinimda,
  onSubmit,
}: {
  /** Seçili dersin kanonik `q` değeri; "" = seçim yok. */
  ders: string;
  /** Seçili dersin görünen adı (özet ve input değeri için). */
  dersEtiket: string;
  /**
   * Seçim değişti. `label` aynı zamanda kutuda GÖRÜNEN metindir.
   *
   * Ham metin de yukarı çıkar (kontrollü bileşen): eskiden burada yerel bir
   * `text` state'i vardı ve dışarı hiç sızmıyordu; yazmaya başlayınca seçim
   * bozulduğu için (`onDersChange("","")`) sayfa yalnız SEÇİLMİŞ dersi
   * yazabiliyordu. Sonuç: "matematik" yazıp listeden seçmeden Ara'ya basan
   * kullanıcının yazdığı şey hiçbir yere gitmiyordu.
   */
  onDersChange: (q: string, label: string) => void;
  /** Ders şekli — TEK seçim, `""` = fark etmez. */
  sekil: DersSekli;
  setSekil: (v: DersSekli) => void;
  /** Yer YALNIZ "Yüz yüze" seçiliyken sorulur (bkz. AramaSecicileri.tsx). */
  yer: YerSecimi | null;
  setYer: (v: YerSecimi | null) => void;
  /** "Yakınımda" niyeti — telefonun adımlı yüzeyiyle aynı seçenek. */
  yakinimda?: boolean;
  setYakinimda?: (v: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  // Kutunun metni = `dersEtiket`. Seçim yapılınca etiket, yazılırken ham
  // metin — ikisi de yukarıda tek state'te tutulur (kontrollü bileşen).
  const text = dersEtiket;
  const [focused, setFocused] = useState(false);
  const dersId = useId();
  const sekilId = useId();
  const yerId = useId();
  // Üçüncü bölme YALNIZ yüz yüze seçiliyken var. Kullanıcının tasarımı:
  // uzaktan ders arayana yer sormak anlamsız, üstelik uzaktan eğitmenlerin
  // ilçesi tasarım gereği boş olduğu için onları sessizce elerdi.
  const yerGorunur = sekil === TeachingMode.IN_PERSON;

  /* ODAK BİR SONRAKİ BOŞ ALANA GEÇER (kullanıcı kararı, 16 Eyl 2026): telefon
     adımlı yüzeyde seçim yapılınca sıradaki adım açılıyor; masaüstü hapı
     seçimden sonra olduğu yerde kalıyordu. Seçiciler odaklanınca kendi
     panelini açtığı için (`useSecici.ac`) odağı taşımak paneli de açar.
     Zamanlayıcı `setTimeout(0)`: tıklama olayı bittiğinde React durumu
     zaten işlemiş oluyor (ayrık olayda eşzamanlı flush), hedef bölme (Yer)
     DOM'da. `requestAnimationFrame` DEĞİL: arka plandaki sekmede kare
     çağrıları ertelenir, odak hiç gelmezdi (ölçüldü). Seçicinin kendi
     `kapat`ı tetikleyiciyi eşzamanlı blur'lar; bizim odak ondan sonra gelir. */
  const odagiTasi = (id: string) => {
    window.setTimeout(() => document.getElementById(id)?.focus(), 0);
  };
  // Öneri paneli seçicilerle AYNI desende `fixed` konumlanır: navbar'ın
  // max-height'la katlanan kabı `absolute` paneli akışa karıştırıyordu
  // ("seçenekler ana akışın altına yükleniyor" hatası).
  // NN/g Autocomplete: panel yalnız `Ders` bölmesinin altına hizalanır,
  // tüm arama çubuğunu kaplayacak kadar büyümez.
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dersBolmeRef = useRef<HTMLDivElement>(null);
  const sekilBolmeRef = useRef<HTMLDivElement>(null);
  const yerBolmeRef = useRef<HTMLDivElement>(null);

  const olc = useCallback(() => {
    const slotRect = dersBolmeRef.current?.getBoundingClientRect();
    const formRect = formRef.current?.getBoundingClientRect();
    if (!slotRect) return;
    const maxW = Math.min(340, window.innerWidth - 24);
    const width = Math.min(Math.max(slotRect.width, 260), maxW);
    const left = Math.max(12, Math.min(slotRect.left, window.innerWidth - width - 12));
    const top = (formRect ? formRect.bottom : slotRect.bottom) + 8;
    setPos({ top, left, width });
  }, []);

  useEffect(() => {
    if (!focused) return;
    const vv = window.visualViewport;
    window.addEventListener("scroll", olc, { passive: true, capture: true });
    window.addEventListener("resize", olc);
    vv?.addEventListener("resize", olc);
    vv?.addEventListener("scroll", olc);
    return () => {
      window.removeEventListener("scroll", olc, { capture: true });
      window.removeEventListener("resize", olc);
      vv?.removeEventListener("resize", olc);
      vv?.removeEventListener("scroll", olc);
    };
  }, [focused, olc]);

  // Öneri kutusu TAM katalogdan beslenir, ancak NN/g Autocomplete kurallarına
  // göre görsel gürültüyü azaltmak için boşken en popüler 6 ders, yazarken
  // en fazla 8 eşleşen ders gösterilir.
  const { data: katalog } = useSubjects("secim");
  const aramaMetni = ders && text === dersEtiket ? "" : text;
  const maxOneri = aramaMetni.trim() ? 8 : 6;
  const oneriler = dersAra(katalog, aramaMetni, maxOneri)
    .flatMap((g) => g.dersler)
    .slice(0, maxOneri);
  const acik = focused && oneriler.length > 0 && pos != null;

  const odaklan = () => {
    olc();
    setFocused(true);
  };

  return (
    <div className="relative w-full max-w-2xl">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        className="flex w-full flex-col items-stretch rounded-3xl border border-slate-200/90 bg-white p-2 shadow-[0_6px_24px_rgba(15,23,42,0.10)] transition hover:shadow-[0_8px_28px_rgba(15,23,42,0.13)] md:flex-row md:items-center md:rounded-full"
      >
        {/* İki bölme EŞİT genişlikte (flex-1 basis-0) — kullanıcı kararı.
            Sınıf artık INPUT'ta değil sarmalayıcıda: etiket ile girdi alt alta
            duruyor. Sayı bölme başına BİR kalmalı, `aramaHapiIkizligi`
            nöbetçisi bunu sayıyor. */}
        <div
          ref={dersBolmeRef}
          className={BOLME + " min-h-[52px] px-3.5 md:min-h-0 md:pl-4 md:pr-3"}
        >
          <DersSlotIkon />
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <label htmlFor={dersId} className={ETIKET}>
              Ders
            </label>
            <input
              id={dersId}
              type="text"
              value={text}
              // Yazmaya başlayınca SEÇİM bozulur ama METİN korunur: yazılan
              // şey artık `q=` olarak aramaya gidiyor (bkz. aramaUrl.dersSorgusu).
              onChange={(e) => onDersChange("", e.target.value)}
              onFocus={odaklan}
              onBlur={() => setFocused(false)}
              placeholder="Ders ekleyin"
              className={GIRDI}
            />
          </div>
        </div>

        <div className="h-px w-full shrink-0 bg-slate-200/80 md:h-8 md:w-px" />

        {/* Ders girdisiyle AYNI his: aktif bölme ince odak halkasıyla belirginleşir. */}
        <div
          ref={sekilBolmeRef}
          className={BOLME + " min-h-[52px] px-3.5 md:min-h-0 md:pl-3.5 md:pr-2.5"}
        >
          <SekilSlotIkon />
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <label htmlFor={sekilId} className={ETIKET}>
              Ders şekli
            </label>
            <SekilSelect
              id={sekilId}
              value={sekil}
              onChange={(v) => {
                setSekil(v);
                // Yüz yüzeden çıkıldığında yer seçimi de düşer: görünmeyen bir
                // alanın sessizce aramaya karışması, kullanıcının göremediği
                // bir filtre demektir.
                if (v !== TeachingMode.IN_PERSON) setYer(null);
                if (v === TeachingMode.IN_PERSON && !yer && !yakinimda) odagiTasi(yerId);
                else if (!ders && !dersEtiket) odagiTasi(dersId);
              }}
              hizaRef={sekilBolmeRef}
              // cursor-pointer YOK: burası artık yazılabilir bir metin alanı,
              // el imleci "buraya yazılmaz" hissi veriyordu.
              triggerClassName="w-full min-w-0 bg-transparent text-base font-medium text-slate-700 outline-none md:text-[15px]"
            />
          </div>
        </div>

        {/* ÜÇÜNCÜ bölme — yalnız yüz yüzede. Hapın dış genişliği sabit kalır,
            bölmeler kendi aralarında yeniden paylaşır. */}
        {yerGorunur && (
          <>
            <div className="h-px w-full shrink-0 bg-slate-200/80 md:h-8 md:w-px" />
            <div
              ref={yerBolmeRef}
              className={BOLME + " min-h-[52px] px-3.5 md:min-h-0 md:pl-3.5 md:pr-2.5"}
            >
              <YerSlotIkon />
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <label htmlFor={yerId} className={ETIKET}>
                  Yer
                </label>
                <YerSelect
                  id={yerId}
                  value={yer}
                  onChange={(v) => {
                    setYer(v);
                    // İlçe ya da "Tüm yerler" seçimi yakınımda niyetini düşürür:
                    // ikisi aynı anda anlamsız (aynı kural `AramaAdimlari`).
                    setYakinimda?.(false);
                  }}
                  yakinimda={yakinimda}
                  hizaRef={yerBolmeRef}
                  triggerClassName="w-full min-w-0 bg-transparent text-base font-medium text-slate-700 outline-none md:text-[15px]"
                />
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          aria-label="Ara"
          className="mt-1.5 flex h-12 w-full shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-marka to-marka-hover text-marka-fg transition hover:from-marka-hover hover:to-marka-hover active:scale-95 md:ml-1.5 md:mt-0 md:h-[50px] md:w-[50px]"
        >
          <SearchIconSvg />
          <span className="ml-2 text-base font-semibold md:hidden">Ara</span>
        </button>
      </form>

      {/* Kompakt ders önerileri — NN/g Autocomplete: yalnız `Ders` bölmesinin
          genişliğinde açılır, boşken 6 popüler ders, yazarken en fazla 8 sonuç. */}
      {acik && (
        <div
          style={{ position: "fixed", top: pos!.top, left: pos!.left, width: pos!.width }}
          className="z-[90] max-h-[min(340px,50vh)] overflow-y-auto rounded-2xl border border-slate-200/80 bg-white py-1 shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
        >
          {!aramaMetni.trim() && (
            <p className="px-3.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Popüler dersler
            </p>
          )}
          <div className="divide-y divide-slate-100">
            {oneriler.map((s) => (
              <button
                key={s.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  // `setText` ÇAĞRILMAZ: kutu artık kontrollü ve `setText`
                  // "seçimi boşalt" anlamına geliyor — hemen ardından
                  // çağrılsaydı bu satırda yazılan seçimi siler, aramaya
                  // `?subject=` yerine `?q=` giderdi (gerçek tarayıcı
                  // turunda böyle yakalandı).
                  onDersChange(s.name, s.name);
                  setFocused(false);
                  if (!sekil) odagiTasi(sekilId);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition hover:bg-slate-50"
              >
                <SearchIconSvg className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── KutuphaneArama: `DersArama`nın kütüphane ikizi (kullanıcı kararı, 7 Eyl) ──
   Ana sayfada iki sekme iki AYRI arama tasarımı gösteriyordu: eğitmende
   yazılabilir iki bölme, kütüphanede pin + açılır ilçe menüsü + serbest metin.
   Aynı çubuğun iki farklı hâli olmasının bir gerekçesi yoktu.

   Sıralama ve görünüm artık birebir aynı: solda yazılan alan, ayraç, sağda
   mekân alanı, sağ uçta Ara. TEK fark sağ bölmenin içeriği — eğitmende
   "Online / Yüz yüze / İkisi de olur" satırları var, kütüphanede yok
   (fiziksel mekân). Kabuk sınıfları `DersArama` ile ortak; biri değişirse
   diğeri de değişmeli — nöbetçi: `__guards__/aramaHapiIkizligi.test.ts`. */

/* AD KUTUSU YOK (kullanıcı kararı, 16 Eyl 2026): kimse kütüphaneyi adıyla
   aramıyor, semtiyle arıyor. Telefonun adımlı yüzeyi 10 Eyl'den beri böyleydi;
   masaüstü hapı da artık tek soru sorar: NEREDE? `q` alanı adres şemasında
   duruyor (paylaşılan eski bağlantılar kırılmasın) ama hiçbir hap yazmıyor. */
export function KutuphaneArama({
  yer,
  setYer,
  yakinimda = false,
  setYakinimda,
  onSubmit,
}: {
  /** Seçili yer — ilçe ya da mahalle (bkz. lib/yerArama.ts). Ayrı bir ilçe
   *  listesi taşınmaz: `YerSecimi` ilçeyi zaten içinde tutuyor. */
  yer: YerSecimi | null;
  setYer: (v: YerSecimi | null) => void;
  /** "Yakınımda" niyeti — adreste `yakinimda=1`. */
  yakinimda?: boolean;
  setYakinimda?: (v: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const yerBolmeRef = useRef<HTMLDivElement>(null);
  const ilceId = useId();

  return (
    <div className="relative w-full max-w-2xl">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        className="flex w-full flex-col items-stretch rounded-3xl border border-slate-200/90 bg-white p-2 shadow-[0_6px_24px_rgba(15,23,42,0.10)] transition hover:shadow-[0_8px_28px_rgba(15,23,42,0.13)] md:flex-row md:items-center md:rounded-full"
      >
        {/* Tek bölme; kabuk sınıfı `DersArama` ile ortak (`BOLME`). */}
        <div
          ref={yerBolmeRef}
          className={BOLME + " min-h-[52px] px-3.5 md:min-h-0 md:pl-4 md:pr-2.5"}
        >
          <YerSlotIkon />
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <label htmlFor={ilceId} className={ETIKET}>
              Yer
            </label>
            <YerSelect
              id={ilceId}
              value={yer}
              onChange={(v) => {
                setYer(v);
                setYakinimda?.(false);
              }}
              yakinimda={yakinimda}
              hizaRef={yerBolmeRef}
              triggerClassName="w-full min-w-0 bg-transparent text-base font-medium text-slate-700 outline-none md:text-[15px]"
            />
          </div>
        </div>

        <button
          type="submit"
          aria-label="Ara"
          className="mt-1.5 flex h-12 w-full shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-marka to-marka-hover text-marka-fg transition hover:from-marka-hover hover:to-marka-hover active:scale-95 md:ml-1.5 md:mt-0 md:h-[50px] md:w-[50px]"
        >
          <SearchIconSvg />
          <span className="ml-2 text-base font-semibold md:hidden">Ara</span>
        </button>
      </form>
    </div>
  );
}

// Kompakt (daralmış) arama — navbar ortasında bir buton. Tıklayınca geniş
// navbar (kategoriler + büyük arama) YERİNDE açılır; sayfa kaymaz.
export function CompactSearch({
  active: _active,
  placeholder,
  parcalar,
  onOpen,
}: {
  active: CategoryKey;
  /** Hiç parça yokken görünen davet ("Aramaya başlayın"). */
  placeholder: string;
  /**
   * Aramanın parçaları, soldan sağa, "|" ile ayrılır: masaüstünde
   * "Çukurova | Matematik | Yüz yüze" (Airbnb: "Anywhere | Any week | Add
   * guests"). Boş dizi → placeholder. Hap parçaları YORUMLAMAZ; sırayı ve
   * metni `lib/aramaBasligi` verir, böylece telefon başlığıyla ayrışamaz.
   */
  parcalar: string[];
  onOpen: () => void;
}) {
  const dolu = parcalar.filter(Boolean);

  return (
      <button
      type="button"
      onClick={onOpen}
      aria-label="Aramayı aç"
      className="flex w-full items-center justify-start gap-2 rounded-full border border-slate-200 bg-white py-2.5 pl-3.5 pr-2 shadow-[0_1px_8px_rgba(15,23,42,0.08)] transition hover:shadow-md md:w-[320px] md:max-w-[82vw] md:py-1.5 md:pl-3.5 md:pr-1.5 lg:w-[400px] xl:w-[440px]"
    >
      <SearchIconSvg className="h-4 w-4 shrink-0 text-slate-500 md:hidden" />

      {dolu.length === 0 ? (
        <span className="min-w-0 flex-1 truncate text-left text-sm font-medium text-slate-500 md:text-sm md:font-normal md:text-slate-500">
          {placeholder}
        </span>
      ) : (
        <span className="flex min-w-0 flex-1 items-center justify-start gap-2">
          {dolu.map((parca, i) => (
            <span key={`${i}:${parca}`} className="flex min-w-0 items-center gap-2">
              {i > 0 && (
                /* "|" ayraç — telefonda ilk parçadan sonrası gizli (hap dar). */
                <span className="hidden h-5 w-px shrink-0 bg-slate-200 md:block" />
              )}
              <span
                className={`min-w-0 truncate text-sm font-semibold text-slate-800 md:text-sm ${
                  i === 0 ? "" : "hidden md:inline"
                }`}
              >
                {parca}
              </span>
            </span>
          ))}
        </span>
      )}

      <span className="ml-1 hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-marka to-marka-hover text-marka-fg md:flex">
        <SearchIconSvg className="h-4 w-4" />
      </span>
    </button>
  );
}
