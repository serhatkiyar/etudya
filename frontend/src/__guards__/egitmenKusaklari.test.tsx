/**
 * ANA SAYFA KUŞAK SÖZLEŞMESİ — sahte sınav kuşakları ve istenmeyen listeler yok.
 *
 * Ana sayfada eskiden aynı eğitmen kümesini tekrarlayan sahte "TYT'ye hazırlık",
 * "YKS Hazırlık", "AYT'ye hazırlık" kuşakları vardı. Kullanıcı kararıyla ana
 * sayfa sadeleştirildi: hero + 3×3 branş kartları + öğrenci yorum kartları +
 * "Öğretmen ol" çağrısı; eğitmen listesi yalnızca `/egitmenler` sayfasında yaşar.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import Landing from "@/pages/Landing";

function sayfayiBas() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <Landing />
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

afterEach(cleanup);

describe("ana sayfa kuşak sözleşmesi", () => {
  it("NÖBETÇİ: ana sayfa hero, branş kartları ve Öğretmen ol bloğuyla çiziliyor", () => {
    sayfayiBas();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.getByText("Matematik öğretmenleri")).toBeTruthy();
    expect(screen.getByText("Öğretmen ol")).toBeTruthy();
  });

  it("TYT/AYT/YKS/LGS sahte kuşak başlıkları KALMADI", () => {
    sayfayiBas();
    const basliklar = screen
      .queryAllByRole("heading")
      .map((h) => h.textContent?.trim() ?? "");
    for (const yasak of [/TYT/i, /AYT/i, /YKS/i, /LGS/i]) {
      expect(basliklar.some((b) => yasak.test(b))).toBe(false);
    }
  });

  it("ana sayfada Reklam / Öğretmenler kuşağı çizilmez (arama /egitmenler sayfasında)", () => {
    sayfayiBas();
    const h2ler = screen
      .queryAllByRole("heading", { level: 2 })
      .map((h) => h.textContent?.trim() ?? "");
    expect(h2ler).not.toContain("Reklam");
    expect(h2ler).not.toContain("Öğretmenler");
  });
});
