import { useEffect, useState } from "react";

const DEFAULT_SKELETON_DELAY_MS = 250;

function useDelayedReveal(delayMs: number): boolean {
  const [visible, setVisible] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  return visible;
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <div
      className={`${className} animate-spin motion-reduce:animate-none rounded-full border-2 border-slate-300 border-t-marka`}
      role="status"
      aria-label="Yükleniyor"
    />
  );
}

export function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 ">
      <div className="h-8 w-8 animate-spin motion-reduce:animate-none rounded-full border-4 border-slate-300 border-t-marka " />
    </div>
  );
}

function SkeletonCards() {
  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <div className="h-7 w-52 max-w-[70%] rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
        <div className="h-4 w-80 max-w-full rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5"
          >
            <div className="h-32 w-full rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-3/4 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-1/2 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Kabuk içi (ör. KeşifKabuğu / panel) gecikmeli iskelet.
 * İlk `delayMs` (varsayılan 250ms) boyunca saydam yer tutucu döner; hızlı
 * chunk geçişlerinde spinner/iskelet parlamasını ve altbilgi sıçramasını önler.
 */
export function DelayedPanelSkeleton({
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}: {
  delayMs?: number;
}) {
  const visible = useDelayedReveal(delayMs);

  if (!visible) {
    return (
      <div
        className="min-h-[60vh] w-full"
        role="status"
        aria-busy="true"
        aria-label="İçerik yükleniyor"
      />
    );
  }

  return (
    <div
      className="mx-auto min-h-[60vh] w-full max-w-6xl px-4 py-6 sm:px-6"
      role="status"
      aria-busy="true"
      aria-label="İçerik yükleniyor"
    >
      <SkeletonCards />
      <span className="sr-only">İçerik yükleniyor</span>
    </div>
  );
}

/**
 * Rota düzeyinde gecikmeli tam sayfa iskeleti (NN/g 250ms görünürlük eşiği).
 * İlk 250ms içinde çözülen geçişlerde yalnızca sakin sayfa zeminini korur;
 * daha uzun süren yüklemelerde başlık + kart yapısında hafif bir iskelet çizer.
 */
export function DelayedPageSkeleton({
  delayMs = DEFAULT_SKELETON_DELAY_MS,
}: {
  delayMs?: number;
}) {
  const visible = useDelayedReveal(delayMs);

  if (!visible) {
    return (
      <div
        className="min-h-screen w-full bg-slate-50"
        role="status"
        aria-busy="true"
        aria-label="Sayfa yükleniyor"
      />
    );
  }

  return (
    <div
      className="min-h-screen w-full bg-slate-50"
      role="status"
      aria-busy="true"
      aria-label="Sayfa yükleniyor"
    >
      <div className="border-b border-slate-200/80 bg-slate-50">
        <div className="mx-auto flex h-16 w-full max-w-screen-2xl items-center justify-between px-4 sm:px-6 md:h-[72px]">
          <div className="h-8 w-28 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
          <div className="flex items-center gap-3">
            <div className="hidden h-8 w-20 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none sm:block" />
            <div className="h-9 w-9 rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <SkeletonCards />
      </div>
      <span className="sr-only">Sayfa yükleniyor</span>
    </div>
  );
}
