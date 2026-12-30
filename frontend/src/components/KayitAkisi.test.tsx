import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useSearchParams } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { fetchMe, login, register } from "@/api/auth";
import { ROUTES } from "@/lib/routes";
import { ROLE_IDS } from "@/types";

import { KayitAkisi } from "./KayitAkisi";

/**
 * Kayıt akışı üç adımdır ve sıra ÜRÜN KARARIdır.
 *
 * Tek ekranda altı etkileşim vardı (ad, soyad, e-posta, parola, rol sekmesi,
 * onay kutusu) ve kullanıcı bunu "ben bile girmek istemiyorum" diye tarif etti.
 * İlk ekranın maliyeti düştükçe başlama oranı artar; bu testler ilk ekranın
 * yeniden şişmesini engeller.
 */

vi.mock("@/api/auth", async () => {
  const gercek = await vi.importActual<typeof import("@/api/auth")>("@/api/auth");
  return {
    ...gercek,
    register: vi.fn(),
    login: vi.fn(),
    fetchMe: vi.fn(),
    fetchOAuthProviders: vi.fn().mockResolvedValue({
      google: false,
      google_start_url: null,
    }),
  };
});

function AdresGozcusu() {
  const konum = useLocation();
  return <div data-testid="adres">{konum.pathname + konum.search}</div>;
}

function kur(
  rol: "client" | "tutor" = "client",
  secenekler?: {
    initialEntries?: string[];
    onSuccess?: () => void;
    onGirisYap?: (email: string) => void;
  }
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={secenekler?.initialEntries}>
        <AdresGozcusu />
        <KayitAkisi
          baslangicRolu={rol}
          onSuccess={secenekler?.onSuccess}
          onGirisYap={secenekler?.onGirisYap}
          girisBaglantisi={<span>giris</span>}
        />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("KayitAkisi — ilk ekran", () => {
  it("YALNIZ e-posta sorar; ad, soyad ve şifre GÖRÜNMEZ", async () => {
    kur();
    expect(screen.getByLabelText(/E-posta/i)).toBeTruthy();
    // Asıl iddia bu: ilk ekranda başka alan YOK.
    expect(screen.queryByLabelText(/^Adınız/i)).toBeNull();
    expect(screen.queryByLabelText(/^Soyadınız/i)).toBeNull();
    expect(screen.queryByLabelText(/Şifre/i)).toBeNull();
  });

  it("onay KUTUSU yok, cümle var", async () => {
    kur();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText(/Kaydolarak/i)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /kullanım koşullarımızı/i })
    ).toBeTruthy();
  });

  it("rol SEKMESİ yok; rol geldiğin yoldan belli olur", async () => {
    // Sekme bir etkileşim daha demekti ve bilgi zaten bağlamda var: "Ders Ver"
    // düğmesi `?role=tutor` gönderiyor, diğer her yol üye kaydı.
    kur();
    expect(screen.queryByRole("button", { name: "Ders almak" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ders vermek" })).toBeNull();
  });

  it("başlık role göre değişir", async () => {
    kur();
    expect(screen.getByRole("heading", { name: "Üye kaydı" })).toBeTruthy();
  });

  it("öğretmen yolundan gelince başlık bunu söyler", async () => {
    kur("tutor");
    expect(screen.getByRole("heading", { name: "Öğretmen kaydı" })).toBeTruthy();
  });

  /* Rol, adres parametresinde yaşayan ve sonradan DEĞİŞTİRİLEMEYEN bir hesap
     özelliği. Başlık bir adımda rolü, sonraki adımlarda ilerlemeyi söylerken
     eğitmen adayı ikinci ekranda "Üyelik" görüyordu — yani başka bir rolün
     adını. Bu iki düğüm o bağlam kaybının geri gelmesini engeller. */
  it("ROL KAYBOLMAZ: sonraki adımlarda da başlık öğretmen kaydı der", async () => {
    const kullanici = userEvent.setup();
    kur("tutor");

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(
      screen.getByRole("button", { name: "E-posta ile kaydol" })
    );

    expect(await screen.findByLabelText(/^Adınız/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Öğretmen kaydı" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Üye/ })).toBeNull();
  });

  it("üye kaydının ilk adımında altta 'Öğretmen misin?' satırı vardır", async () => {
    // Metin satırı ("Üye olarak kaydoluyorsun · Eğitmen olarak kaydol")
    // kalktı (16 Eyl 2026); eğitmen yolu giriş penceresiyle aynı satır.
    kur();
    expect(screen.queryByText(/olarak kaydoluyorsun/)).toBeNull();
    expect(screen.getByRole("button", { name: /Öğretmen misin\?/ })).toBeTruthy();
  });

  it("öğretmen kaydında 'Öğretmen misin?' satırı yoktur ama 'Üye kaydına geç' vardır", async () => {
    const kullanici = userEvent.setup();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    function DinamikKabuk() {
      const [sp] = useSearchParams();
      const rol = sp.get("role") === "tutor" ? "tutor" : "client";
      return (
        <>
          <AdresGozcusu />
          <KayitAkisi baslangicRolu={rol} girisBaglantisi={<span>giris</span>} />
        </>
      );
    }
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/kayit?role=tutor"]}>
          <DinamikKabuk />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.queryByRole("button", { name: /Öğretmen misin\?/ })).toBeNull();
    const gecDugmesi = screen.getByRole("button", { name: /Üye kaydına geç/i });
    await kullanici.click(gecDugmesi);

    expect(await screen.findByRole("heading", { name: "Üye kaydı" })).toBeTruthy();
    expect(screen.getByTestId("adres").textContent).toBe("/kayit");
  });

  it("ilk adımın düğmesi ne yapacağını söyler", async () => {
    // "Devam et" hangi yola girdiğini söylemiyordu; kullanıcı düğmeye basmadan
    // ne olacağını bilmeli.
    kur();
    expect(
      screen.getByRole("button", { name: "E-posta ile kaydol" })
    ).toBeTruthy();
  });

  it("ilk ekranda geri düğmesi YOKTUR", async () => {
    kur();
    expect(
      screen.queryByRole("button", { name: /Önceki adıma dön/i })
    ).toBeNull();
  });
});

describe("KayitAkisi — adımlar arası geçiş", () => {
  it("e-posta → ad/soyad → şifre sırasıyla ilerler", async () => {
    const kullanici = userEvent.setup();
    kur();

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(
      screen.getByRole("button", { name: "E-posta ile kaydol" })
    );

    // 2. adim
    expect(await screen.findByLabelText(/^Adınız/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Soyadınız/i)).toBeTruthy();
    expect(screen.queryByLabelText(/E-posta/i)).toBeNull();

    await kullanici.type(screen.getByLabelText(/^Adınız/i), "Ada");
    await kullanici.type(screen.getByLabelText(/^Soyadınız/i), "Deneme");
    await kullanici.click(screen.getByRole("button", { name: "Devam et" }));

    // 3. adim
    expect(
      await screen.findByLabelText(/^Şifre/i, { selector: "input" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Kayıt Ol" })).toBeTruthy();
  });

  it("geri düğmesi önceki adıma döner ve GİRİLEN VERİYİ korur", async () => {
    const kullanici = userEvent.setup();
    kur();

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(
      screen.getByRole("button", { name: "E-posta ile kaydol" })
    );
    await kullanici.click(
      await screen.findByRole("button", { name: /Önceki adıma dön/i })
    );

    // Veri kaybolursa kullanici e-postasini yeniden yazmak zorunda kalir ve
    // "geri" dugmesi bir kolaylik olmaktan cikip cezaya doner.
    const alan = (await screen.findByLabelText(/E-posta/i)) as HTMLInputElement;
    expect(alan.value).toBe("ada@ornek.com");
  });

  it("Google düğmesi YALNIZ ilk adımda görünür", async () => {
    // Sağlayıcı kapalı olduğu için düğme hiç çizilmez; burada ölçülen, ayırıcı
    // ve yasal cümlenin sonraki adımlarda ekranı kalabalıklaştırmaması.
    const kullanici = userEvent.setup();
    kur();
    expect(screen.getByText(/Kaydolarak/i)).toBeTruthy();

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(
      screen.getByRole("button", { name: "E-posta ile kaydol" })
    );

    expect(await screen.findByLabelText(/^Adınız/i)).toBeTruthy();
    expect(screen.queryByText(/Kaydolarak/i)).toBeNull();
  });
});

describe("KayitAkisi — modal bağlam koruma (S4)", () => {
  it("modal içi üye kaydı sayfayı KORUR, ana sayfaya yönlendirmez", async () => {
    vi.mocked(register).mockResolvedValueOnce({} as never);
    vi.mocked(login).mockResolvedValueOnce({ access_token: "tok" } as never);
    vi.mocked(fetchMe).mockResolvedValueOnce({
      id: 7,
      role_id: ROLE_IDS.CLIENT,
      email: "ada@ornek.com",
    } as never);

    const onSuccess = vi.fn();
    const kullanici = userEvent.setup();
    kur("client", {
      initialEntries: ["/egitmenler/ali-42?ders=Matematik"],
      onSuccess,
    });

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(screen.getByRole("button", { name: "E-posta ile kaydol" }));
    await kullanici.type(await screen.findByLabelText(/^Adınız/i), "Ada");
    await kullanici.type(screen.getByLabelText(/^Soyadınız/i), "Deneme");
    await kullanici.click(screen.getByRole("button", { name: "Devam et" }));
    await kullanici.type(
      await screen.findByLabelText(/^Şifre/i, { selector: "input" }),
      "GucluSifre123!"
    );
    await kullanici.click(screen.getByRole("button", { name: "Kayıt Ol" }));

    await vi.waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("adres").textContent).toBe(
      "/egitmenler/ali-42?ders=Matematik"
    );
  });
});

describe("KayitAkisi — hata", () => {
  it("409 hatası duyurulur, kurtarma bağlantıları görünür ve düzeltilip ilerleyince KALMAZ", async () => {
    // Regresyon: hata kutusu role="alert" değildi (ekran okuyucu duymuyordu)
    // ve e-posta düzeltilip ilerlenince ad/şifre adımlarında da duruyordu.
    vi.mocked(register).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { detail: "Email already registered" } },
    });
    const onGirisYap = vi.fn();
    const kullanici = userEvent.setup();
    kur("client", { onGirisYap });

    await kullanici.type(screen.getByLabelText(/E-posta/i), "ada@ornek.com");
    await kullanici.click(screen.getByRole("button", { name: "E-posta ile kaydol" }));
    await kullanici.type(await screen.findByLabelText(/^Adınız/i), "Ada");
    await kullanici.type(screen.getByLabelText(/^Soyadınız/i), "Deneme");
    await kullanici.click(screen.getByRole("button", { name: "Devam et" }));
    await kullanici.type(
      await screen.findByLabelText(/^Şifre/i, { selector: "input" }),
      "GucluSifre123!"
    );
    await kullanici.click(screen.getByRole("button", { name: "Kayıt Ol" }));

    // 409 → e-posta adımına dönülür, hata duyurulur ve kurtarma eylemleri çıkar.
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText(/E-posta/i)).toBeTruthy();
    const girisBtn = screen.getByRole("button", { name: "Bu e-posta ile giriş yap" });
    const sifreUnuttumLink = screen.getByRole("link", { name: "Şifremi unuttum" });
    expect(sifreUnuttumLink.getAttribute("href")).toBe(ROUTES.forgotPassword);

    await kullanici.click(girisBtn);
    expect(onGirisYap).toHaveBeenCalledWith("ada@ornek.com");

    await kullanici.click(screen.getByRole("button", { name: "E-posta ile kaydol" }));
    expect(await screen.findByLabelText(/^Adınız/i)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Bu e-posta ile giriş yap" })).toBeNull();
  });
});
