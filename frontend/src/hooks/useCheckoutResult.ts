import { useContext, useEffect } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { toast } from "@/store/toastStore";

/**
 * iyzico ödeme sayfasından dönüşte backend callback'inin eklediği
 * `?odeme=basarili|basarisiz` parametresini bir kez bildirime çevirir,
 * ilgili rezervasyon/pano önbelleklerini tazeler ve URL'den temizler.
 *
 * Parametre history.replaceState ile SENKRON silinir: StrictMode'da effect iki
 * kez koştuğunda ikinci koşum parametreyi bulamaz → çift bildirim olmaz.
 */
export function useCheckoutResultToast() {
  const qc = useContext(QueryClientContext);

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("odeme");
    if (!result) return;
    url.searchParams.delete("odeme");
    window.history.replaceState(window.history.state, "", url.toString());
    if (qc) {
      void qc.invalidateQueries({ queryKey: ["bookings"] });
      void qc.invalidateQueries({ queryKey: ["client-dashboard"] });
    }
    if (result === "basarili") {
      toast.success("Ödemen alındı!");
    } else {
      toast.error("Ödeme tamamlanamadı. Tekrar deneyebilirsin.");
    }
  }, [qc]);
}
