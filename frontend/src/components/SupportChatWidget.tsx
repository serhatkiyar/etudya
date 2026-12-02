import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  escalated?: boolean;
  resolved?: boolean;
  isError?: boolean;
}

const SUPPORT_API_BASE = "/support-api";
const WIDGET_USER_ID = 1;

const ETU_POSES = {
  wave: "/etu-assets/etu-wave.png",
  typing: "/etu-assets/etu-typing.png",
  sad: "/etu-assets/etu-sad.png",
  resolved: "/etu-assets/etu-resolved.png",
} as const;

export function SupportChatWidget() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [convId, setConvId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Merhaba, ben Etu! Etudya hakkında özel ders, iptal/iade veya kullanım sorularını bana sorabilirsin.",
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  // Canlı ders odasında, yönetim panelinde ve /etu sayfasında sohbet balonunu gizle.
  if (
    pathname === "/etu" ||
    pathname.startsWith("/etu/") ||
    pathname.startsWith("/yonetim") ||
    pathname.startsWith("/canli") ||
    pathname.startsWith("/ders/")
  ) {
    return null;
  }

  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const headerPose = loading
    ? ETU_POSES.typing
    : lastAssistantMsg?.escalated || lastAssistantMsg?.isError
      ? ETU_POSES.sad
      : lastAssistantMsg?.resolved
        ? ETU_POSES.resolved
        : ETU_POSES.wave;

  function getMessagePose(m: ChatMessage): string {
    if (m.escalated || m.isError) return ETU_POSES.sad;
    if (m.resolved) return ETU_POSES.resolved;
    return ETU_POSES.wave;
  }

  async function ensureConversation(): Promise<number> {
    if (convId !== null) return convId;
    const res = await fetch(`${SUPPORT_API_BASE}/conversations/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: WIDGET_USER_ID }),
    });
    if (!res.ok) {
      throw new Error("Sohbet başlatılamadı.");
    }
    const data = await res.json();
    const id = Number(data?.conversation?.id);
    if (!id) throw new Error("Geçersiz sohbet yanıtı.");
    setConvId(id);
    return id;
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: text },
    ]);
    setLoading(true);

    try {
      const id = await ensureConversation();
      const res = await fetch(`${SUPPORT_API_BASE}/conversations/${id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      if (res.status === 429) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content:
              "Çok kısa sürede fazla mesaj gönderdin. Lütfen biraz bekleyip tekrar dene.",
            isError: true,
          },
        ]);
        return;
      }

      if (!res.ok) {
        throw new Error("Yanıt alınamadı.");
      }

      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Şu an yanıt veremiyorum.",
          escalated: data.status === "ESCALATED",
          resolved: data.status === "RESOLVED",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            "Şu an bağlantı kuramadım. Dilersen destek@etudya.com adresinden bize yazabilirsin.",
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div
          role="dialog"
          aria-label="Etu - Etudya AI Destek Asistanı"
          className="mb-3 flex h-[470px] w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-[375px]"
        >
          <div className="flex items-center justify-between bg-marka px-4 py-3 text-marka-fg">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
                <img
                  src={headerPose}
                  alt="Etu"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">Etu</p>
                <p className="text-[11px] text-white/85">
                  {loading ? "Yanıt yazıyor..." : "Etudya AI Destek Asistanı"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Etu sohbetini kapat"
              className="rounded-lg p-1 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18 18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-end gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <img
                    src={getMessagePose(m)}
                    alt="Etu"
                    className="h-7 w-7 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80"
                  />
                )}
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm bg-marka text-marka-fg"
                      : "rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.escalated && (
                    <span className="mt-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      Destek talebi oluşturuldu
                    </span>
                  )}
                  {m.resolved && (
                    <span className="mt-1.5 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                      Sorun çözüldü
                    </span>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-end gap-2 justify-start">
                <img
                  src={ETU_POSES.typing}
                  alt="Etu yazıyor"
                  className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80"
                />
                <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 shadow-sm">
                  Etu yazıyor...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Etu'ya sor..."
              disabled={loading}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-marka focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Gönder"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marka text-marka-fg transition hover:bg-marka-hover disabled:opacity-40"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"
                />
              </svg>
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Etu sohbetini kapat" : "Etu AI Asistanı aç"}
        className="flex items-center gap-2 rounded-full bg-marka py-1.5 pl-1.5 pr-3.5 text-sm font-semibold text-marka-fg shadow-lg transition hover:bg-marka-hover active:scale-95"
      >
        <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
          <img
            src={open ? headerPose : ETU_POSES.wave}
            alt="Etu"
            className="h-full w-full object-contain"
          />
        </span>
        <span className="hidden sm:inline">Etu</span>
      </button>
    </div>
  );
}
