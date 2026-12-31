import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Seo } from "@/components/Seo";
import { JsonLd } from "@/components/JsonLd";
import { SITE_NAME, siteUrl, absoluteUrl } from "@/lib/seo";
import { DersArama } from "@/components/HeroSearch";
import type { DersSekli } from "@/components/AramaSecicileri";
import { dersSorgusu, egitmenAramaAdresi } from "@/lib/aramaUrl";
import { type YerSecimi, yerinIlceleri } from "@/lib/yerArama";
import { useGirisAdresi } from "@/hooks/useGirisKapisi";

type BransKart = {
  ad: string;
  q: string;
  alt: string;
  ikon: ReactNode;
};

const BRANS_KARTLARI: BransKart[] = [
  {
    ad: "Matematik",
    q: "Matematik",
    alt: "Birebir online & yüz yüze",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 7h14M9 7v11M15 7v8a3 3 0 0 0 3 3" />
      </svg>
    ),
  },
  {
    ad: "İngilizce",
    q: "İngilizce",
    alt: "Konuşma, dil bilgisi & sınav",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </svg>
    ),
  },
  {
    ad: "Fizik",
    q: "Fizik",
    alt: "Kavram ve soru çözümü",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-30 12 12)" />
      </svg>
    ),
  },
  {
    ad: "Türkçe",
    q: "Türkçe",
    alt: "Paragraf, dil bilgisi & edebiyat",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  {
    ad: "Kimya",
    q: "Kimya",
    alt: "Temel ve ileri seviye",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
        <path d="M7.5 15h9" />
      </svg>
    ),
  },
  {
    ad: "Biyoloji",
    q: "Biyoloji",
    alt: "Görsel ve konu odaklı",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
      </svg>
    ),
  },
  {
    ad: "Geometri",
    q: "Geometri",
    alt: "Adım adım çizimle pratik",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19 12 5l8 14Z" />
        <path d="M12 5v14" />
      </svg>
    ),
  },
  {
    ad: "Almanca",
    q: "Almanca",
    alt: "Başlangıçtan ileri seviyeye",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    ),
  },
  {
    ad: "Yazılım",
    q: "Yazılım",
    alt: "Proje ve kodlama dersleri",
    ikon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m8 18-6-6 6-6M16 6l6 6-6 6M14 4l-4 16" />
      </svg>
    ),
  },
];

const OGRENCI_YORUMLARI = [
  {
    brans: "Matematik",
    ad: "Deniz K.",
    alt: "Birebir Online",
    basHarf: "DK",
    yorum:
      "6 haftada türev ve integral hızım yarı yarıya arttı; her ders sonunda bıraktığı pratik seti sayesinde konular tam oturdu.",
    kartSinifi: "bg-[#DCEBFF] md:-rotate-2",
  },
  {
    brans: "İngilizce",
    ad: "Arda B.",
    alt: "Konuşma Pratiği",
    basHarf: "AB",
    yorum:
      "Haftada iki kez yaptığımız 50 dakikalık canlı pratiklerle artık iş toplantılarında sunumları rahatça yapabiliyorum.",
    kartSinifi: "bg-[#FEF0C7] md:translate-y-2 md:rotate-[1.5deg]",
  },
  {
    brans: "Almanca",
    ad: "Selin T.",
    alt: "B1 Hazırlık",
    basHarf: "ST",
    yorum:
      "Sınava 2 ay kala başladık; ortak tahtada yazma ve dinleme pratikleri sayesinde ilk denemede 88 puanla geçtim.",
    kartSinifi: "bg-[#D1FAE5] md:-rotate-[1.5deg]",
  },
  {
    brans: "Fizik",
    ad: "Kaan M.",
    alt: "Online & Yüz yüze",
    basHarf: "KM",
    yorum:
      "Elektrik ve manyetizmayı ezberletmeden, adım adım çizerek anlattı. Konu eksiğim kalmadığı için artık sadece soru çözüyorum.",
    kartSinifi: "bg-[#FDE8E8] md:translate-y-2 md:rotate-2",
  },
] as const;

export default function Landing() {
  const egitmenKayitAdresi = useGirisAdresi("register", "tutor");
  const navigate = useNavigate();

  const [ders, setDers] = useState("");
  const [dersEtiket, setDersEtiket] = useState("");
  const [sekil, setSekil] = useState<DersSekli>("");
  const [yer, setYer] = useState<YerSecimi | null>(null);
  const [yakinimda, setYakinimda] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(
      egitmenAramaAdresi({
        ...dersSorgusu(ders, dersEtiket),
        sekil: sekil ? [sekil] : [],
        konum: {
          yer: yer?.tur === "mahalle" ? yer : null,
          ilce: yerinIlceleri(yer),
        },
        yakinimda,
      })
    );
  };

  return (
    <>
      <Seo
        canonicalPath="/"
        description="Onaylı öğretmenlerle birebir online veya yüz yüze özel ders. Hedefine ulaştıran öğretmeni hemen bul."
      >
        <JsonLd
          data={[
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: SITE_NAME,
              url: siteUrl(),
              logo: absoluteUrl("/logo.png"),
            },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: SITE_NAME,
              url: siteUrl(),
              potentialAction: {
                "@context": "https://schema.org",
                "@type": "SearchAction",
                target: `${siteUrl()}/egitmenler?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            },
          ]}
        />
      </Seo>

      <div className="-mx-4 -mb-8 space-y-14 bg-white px-4 pb-16 sm:-mx-6 sm:px-6 md:space-y-20 md:pb-24">
        {/* ── 1. PREPLY ÇİZGİSİNDE FERAH MAVİ HERO + KOYU TİPOGRAFİ ──────── */}
        <section className="relative -mx-4 -mt-8 overflow-hidden bg-[#78A9F5] text-slate-950 sm:-mx-6">
          <div className="mx-auto grid w-full max-w-screen-2xl grid-cols-1 items-center gap-8 px-4 pb-8 pt-6 md:grid-cols-12 md:gap-8 md:px-10 md:pb-10 md:pt-10 lg:px-14">
            {/* Sol Kolon */}
            <div className="space-y-6 md:col-span-6">
              <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.06] tracking-tight text-slate-950 sm:text-5xl lg:text-[54px]">
                Onaylı öğretmenlerle online veya yüz yüze özel ders.
              </h1>

              <div className="max-w-2xl pt-2">
                <DersArama
                  ders={ders}
                  dersEtiket={dersEtiket}
                  onDersChange={(qDeger, etiket) => {
                    setDers(qDeger);
                    setDersEtiket(etiket);
                  }}
                  sekil={sekil}
                  setSekil={setSekil}
                  yer={yer}
                  setYer={setYer}
                  yakinimda={yakinimda}
                  setYakinimda={setYakinimda}
                  onSubmit={handleSearch}
                />
              </div>
            </div>

            {/* Sağ Kolon: Pop-out öğrenci + PiP öğretmen + UI kartları */}
            <div className="flex justify-center md:col-span-6 md:justify-end">
              <img
                src="/images/hero/hero-final.png"
                alt="Birebir canlı ders yapan öğrenci ve öğretmen"
                className="h-auto w-full max-w-[660px] select-none object-contain"
                draggable={false}
              />
            </div>
          </div>

          {/* Alt kenar yumuşak dalga geçişi (~) */}
          <div className="pointer-events-none -mb-px w-full leading-none" aria-hidden="true">
            <svg
              viewBox="0 0 1440 80"
              preserveAspectRatio="none"
              className="block h-12 w-full fill-white md:h-16"
            >
              <path d="M0,40 C360,96 1080,-16 1440,40 L1440,80 L0,80 Z" />
            </svg>
          </div>
        </section>

        {/* ── 2. 3x3 BRANŞ / DERS KARTLARI GRİDİ (Preply çizgisi: kutusuz ikon, saf beyaz devamlılık) ─ */}
        <section className="-mx-4 !mt-4 sm:-mx-6 md:!mt-6">
          <div className="mx-auto w-full max-w-screen-2xl px-4 md:px-10 lg:px-14">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BRANS_KARTLARI.map((brans) => (
                <Link
                  key={brans.ad}
                  to={egitmenAramaAdresi({ q: brans.q })}
                  className="group flex items-center justify-between rounded-lg border border-slate-200 bg-white px-6 py-5 transition hover:border-slate-900"
                >
                  <div className="flex items-center gap-5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center text-slate-950 [&>svg]:h-8 [&>svg]:w-8 [&>svg]:stroke-[1.5]">
                      {brans.ikon}
                    </span>
                    <div>
                      <p className="text-lg font-bold tracking-tight text-slate-950 sm:text-[19px]">
                        {brans.ad} öğretmenleri
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{brans.alt}</p>
                    </div>
                  </div>
                  <svg
                    className="h-5 w-5 shrink-0 text-slate-900 transition group-hover:translate-x-0.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="m8.25 4.5 7.5 7.5-7.5 7.5"
                    />
                  </svg>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── 3. ÖĞRENCİ DEĞERLENDİRMELERİ (Yön 2 — Hafif Açılı Renkli Not Kartları) ─ */}
        <section className="-mx-4 sm:-mx-6">
          <div className="mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-10 lg:px-14">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-marka-metin">
                Öğrenci Notları
              </p>
              <h3 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                Öğrencilerimiz ne diyor?
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {OGRENCI_YORUMLARI.map((item) => (
                <article
                  key={item.ad}
                  className={`flex flex-col justify-between gap-5 rounded-xl border-2 border-slate-950 p-5 shadow-[6px_6px_0px_#0F172A] transition-transform duration-200 hover:rotate-0 hover:-translate-y-1 ${item.kartSinifi}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-950/15 bg-white px-2.5 py-1 text-xs font-bold text-slate-950">
                      {item.brans}
                    </span>
                    <div
                      className="flex items-center gap-0.5 text-amber-600"
                      aria-label="5 yıldız"
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <svg
                          key={idx}
                          className="h-4 w-4 fill-current"
                          viewBox="0 0 20 20"
                          aria-hidden="true"
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.955a1 1 0 0 0 .95.69h4.16c.969 0 1.371 1.24.588 1.81l-3.366 2.446a1 1 0 0 0-.364 1.118l1.286 3.955c.3.921-.755 1.688-1.54 1.118l-3.366-2.446a1 1 0 0 0-1.175 0l-3.366 2.446c-.784.57-1.838-.197-1.539-1.118l1.285-3.955a1 1 0 0 0-.364-1.118L2.065 9.382c-.783-.57-.38-1.81.588-1.81h4.16a1 1 0 0 0 .95-.69l1.286-3.955Z" />
                        </svg>
                      ))}
                    </div>
                  </div>

                  <p className="text-[15px] font-medium leading-relaxed text-slate-950">
                    “{item.yorum}”
                  </p>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-950/15 pt-3">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-950/20 bg-white text-xs font-extrabold text-slate-950">
                        {item.basHarf}
                      </span>
                      <span className="text-sm font-bold text-slate-950">
                        {item.ad}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-slate-700">
                      {item.alt}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── 4. ÖĞRETMEN OL (Preply 50/50 keskin 2 kolon bloğu) ─────────── */}
        <section className="-mx-4 sm:-mx-6">
          <div className="mx-auto w-full max-w-[1140px] px-4 md:px-10">
            <div className="grid grid-cols-1 overflow-hidden rounded-lg md:grid-cols-2">
              <div className="relative h-[440px] bg-slate-100 md:h-[540px]">
                <img
                  src="/images/hero/become-tutor.webp?v=2"
                  alt="Etudya'da ders veren öğretmen"
                  className="h-full w-full object-cover object-[50%_40%]"
                />
              </div>
              <div className="flex flex-col justify-center bg-[#78A9F5] p-8 text-slate-950 sm:p-12 md:p-14">
                <p className="text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-[54px]">
                  Öğretmen ol
                </p>
                <p className="mt-4 text-sm leading-relaxed text-slate-900 sm:text-base">
                  Bilgini paylaş, kendi programına göre online veya yüz yüze ders vererek düzenli gelir elde et.
                </p>
                <ul className="mt-6 space-y-2.5 text-base font-bold text-slate-950">
                  <li className="flex items-center gap-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
                    Yeni öğrencilere kolayca ulaş
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
                    Kendi saatlerini ve ders ücretini belirle
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
                    Ödemelerini güvenle ve zamanında al
                  </li>
                </ul>
                <div className="mt-8">
                  <Link
                    to={egitmenKayitAdresi}
                    className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-6 text-base font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                  >
                    <span>Öğretmen olarak katıl</span>
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"
                      />
                    </svg>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
