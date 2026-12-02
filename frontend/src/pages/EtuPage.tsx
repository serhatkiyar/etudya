import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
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

const SAMPLE_PROMPTS = [
  "Derse 5 saat kala iptal edersem iade alabilir miyim?",
  "Etudya'da öğretmen nasıl bulabilirim?",
  "Dersler online mı yoksa yüz yüze mi yapılıyor?",
  "Canlı ders sırasında bağlantım koptu, insan desteğine bağlanmak istiyorum.",
];

const INITIAL_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Merhaba, ben Etu! Etudya'nın yapay zeka destek asistanıyım. Özel ders süreci, iptal/iade kuralları veya platform hakkında merak ettiklerini sorabilirsin.",
};

export default function EtuPage() {
  const [convId, setConvId] = useState<number | null>(null);
  const [convStatus, setConvStatus] = useState<string>("ACTIVE");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = "Etu | Etudya AI Destek Asistanı";
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const activePose = loading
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

  function handleReset() {
    if (loading) return;
    setConvId(null);
    setConvStatus("ACTIVE");
    setMessages([INITIAL_MESSAGE]);
    setInput("");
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

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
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
      const nextStatus: string = data.status || "ACTIVE";
      setConvStatus(nextStatus);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Şu an yanıt veremiyorum.",
          status: nextStatus,
          escalated: nextStatus === "ESCALATED",
          resolved: nextStatus === "RESOLVED",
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

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  const showQuickPrompts = messages.length === 1 && !loading;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 text-sm font-semibold text-slate-700 transition hover:text-marka-metin"
            >
              <img src="/logo.png" alt="Etudya" className="h-6 w-auto" />
            </Link>
            <span className="text-slate-300">/</span>
            <span className="rounded-full bg-marka/10 px-2.5 py-0.5 text-xs font-semibold text-marka-metin">
              Etu AI Asistan
            </span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://github.com/serhatkiyar/support-agent-api"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
            >
              API Kaynak Kodu
            </a>
            <button
              type="button"
              onClick={handleReset}
              disabled={loading || messages.length <= 1}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 disabled:opacity-40"
            >
              Yeni Sohbet
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-5">
        <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between bg-marka px-5 py-3.5 text-marka-fg">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
                <img
                  src={activePose}
                  alt="Etu"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h1 className="text-base font-semibold leading-tight">Etu</h1>
                <p className="text-xs text-white/85">
                  {loading
                    ? "Bilgi tabanında arıyor ve yanıt yazıyor..."
                    : "Etudya AI Asistan"}
                </p>
              </div>
            </div>

            <span className="hidden rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white sm:inline-block">
              {convStatus}
            </span>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
            {showQuickPrompts && (
              <div className="mb-2 flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white p-5 text-center shadow-sm">
                <img
                  src={ETU_POSES.wave}
                  alt="Etu"
                  className="mb-3 h-24 w-24 object-contain"
                />
                <p className="text-sm font-semibold text-slate-800">
                  Hızlı bir soru seçerek Etu'yu deneyebilirsin
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SAMPLE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-marka hover:bg-marka/5 hover:text-marka-metin"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-end gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <img
                    src={getMessagePose(m)}
                    alt="Etu"
                    className="h-8 w-8 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80"
                  />
                )}
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-sm bg-marka text-marka-fg"
                      : "rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {(m.escalated || m.resolved) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {m.escalated && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                          Destek talebi oluşturuldu
                        </span>
                      )}
                      {m.resolved && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          Sorun çözüldü
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-end justify-start gap-2.5">
                <img
                  src={ETU_POSES.typing}
                  alt="Etu yazıyor"
                  className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80"
                />
                <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 shadow-sm">
                  Etu yazıyor...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Etu'ya bir soru yaz..."
              disabled={loading}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-marka focus:bg-white"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Gönder"
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-marka px-4 text-sm font-medium text-marka-fg transition hover:bg-marka-hover disabled:opacity-40"
            >
              <span>Gönder</span>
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
      </main>
    </div>
  );
}
