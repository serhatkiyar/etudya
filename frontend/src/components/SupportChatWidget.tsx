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

interface ChatThread {
  localId: string;
  convId: number | null;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

const SUPPORT_API_BASE = "/support-api";
const WIDGET_USER_ID = 1;
const STORAGE_KEY = "etudya_etu_threads_v1";

const ETU_POSES = {
  wave: "/etu-assets/etu-wave.png",
  typing: "/etu-assets/etu-typing.png",
  sad: "/etu-assets/etu-sad.png",
  resolved: "/etu-assets/etu-resolved.png",
} as const;

function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    content:
      "Merhaba, ben Etu! Etudya hakkında özel ders, iptal/iade veya kullanım sorularını bana sorabilirsin.",
  };
}

function createThread(): ChatThread {
  return {
    localId: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    convId: null,
    title: "Yeni sohbet",
    updatedAt: Date.now(),
    messages: [createWelcomeMessage()],
  };
}

function loadThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createThread()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [createThread()];
}

export function SupportChatWidget() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "list">("chat");
  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads());
  const [activeId, setActiveId] = useState<string>(() => loadThreads()[0].localId);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const activeThread =
    threads.find((t) => t.localId === activeId) ?? threads[0];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 15)));
    } catch {
      // ignore storage quota errors
    }
  }, [threads]);

  useEffect(() => {
    if (view === "chat") {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeThread.messages, loading, open, view]);

  // Canlı ders odasında, yönetim panelinde, /etu sayfasında ve dikkat dağıtmayan
  // fiyatlandırma / ödeme akışında sohbet balonunu gizle.
  if (
    pathname === "/etu" ||
    pathname.startsWith("/etu/") ||
    pathname.startsWith("/yonetim") ||
    pathname.startsWith("/canli") ||
    pathname.startsWith("/ders/") ||
    pathname === "/pricing" ||
    pathname.startsWith("/billing/")
  ) {
    return null;
  }

  const lastAssistantMsg = [...activeThread.messages]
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

  function updateThread(
    localId: string,
    updater: (t: ChatThread) => ChatThread
  ) {
    setThreads((prev) =>
      prev.map((t) => (t.localId === localId ? updater(t) : t))
    );
  }

  function handleNewThread() {
    if (loading) return;
    const fresh = createThread();
    setThreads((prev) => [fresh, ...prev]);
    setActiveId(fresh.localId);
    setView("chat");
    setInput("");
  }

  function handleSelectThread(localId: string) {
    if (loading) return;
    setActiveId(localId);
    setView("chat");
  }

  async function ensureConversation(thread: ChatThread): Promise<number> {
    if (thread.convId !== null) return thread.convId;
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
    updateThread(thread.localId, (t) => ({ ...t, convId: id }));
    return id;
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const current = activeThread;
    const targetId = current.localId;

    setInput("");
    updateThread(targetId, (t) => ({
      ...t,
      title:
        t.title === "Yeni sohbet"
          ? text.length > 42
            ? `${text.slice(0, 42)}…`
            : text
          : t.title,
      updatedAt: Date.now(),
      messages: [
        ...t.messages,
        { id: `u-${Date.now()}`, role: "user", content: text },
      ],
    }));
    setLoading(true);

    try {
      const id = await ensureConversation(current);
      const res = await fetch(`${SUPPORT_API_BASE}/conversations/${id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      if (res.status === 429) {
        updateThread(targetId, (t) => ({
          ...t,
          updatedAt: Date.now(),
          messages: [
            ...t.messages,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              content:
                "Çok kısa sürede fazla mesaj gönderdin. Lütfen biraz bekleyip tekrar dene.",
              isError: true,
            },
          ],
        }));
        return;
      }

      if (!res.ok) {
        throw new Error("Yanıt alınamadı.");
      }

      const data = await res.json();
      updateThread(targetId, (t) => ({
        ...t,
        updatedAt: Date.now(),
        messages: [
          ...t.messages,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: data.reply || "Şu an yanıt veremiyorum.",
            escalated: data.status === "ESCALATED",
            resolved: data.status === "RESOLVED",
          },
        ],
      }));
    } catch {
      updateThread(targetId, (t) => ({
        ...t,
        updatedAt: Date.now(),
        messages: [
          ...t.messages,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content:
              "Şu an bağlantı kuramadım. Dilersen destek@etudya.com adresinden bize yazabilirsin.",
            isError: true,
          },
        ],
      }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div
          role="dialog"
          aria-label="Etu - Etudya AI Destek"
          className="mb-3 flex h-[480px] w-[345px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-[375px]"
        >
          <div className="flex items-center justify-between bg-marka px-3.5 py-3 text-marka-fg">
            <div className="flex items-center gap-2">
              {view === "chat" ? (
                <button
                  type="button"
                  onClick={() => setView("list")}
                  disabled={loading}
                  aria-label="Sohbet geçmişi"
                  title="Sohbetler"
                  className="rounded-lg p-1.5 text-white/85 transition hover:bg-white/15 hover:text-white disabled:opacity-40"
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
                      d="M15.75 19.5 8.25 12l7.5-7.5"
                    />
                  </svg>
                </button>
              ) : null}

              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 shadow-sm">
                <img
                  src={view === "list" ? ETU_POSES.wave : headerPose}
                  alt="Etu"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">
                  {view === "list" ? "Sohbetler" : "Etu"}
                </p>
                <p className="text-[11px] text-white/85">
                  {view === "list"
                    ? "Etudya AI Destek"
                    : loading
                      ? "Yanıt yazıyor..."
                      : "Etudya AI Destek"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleNewThread}
                disabled={loading}
                aria-label="Yeni sohbet"
                title="Yeni sohbet"
                className="rounded-lg p-1.5 text-white/85 transition hover:bg-white/15 hover:text-white disabled:opacity-40"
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
                    d="M12 4.5v15m7.5-7.5h-15"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Destek penceresini kapat"
                className="rounded-lg p-1.5 text-white/85 transition hover:bg-white/15 hover:text-white"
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
                    d="M6 18 18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </div>

          {view === "list" ? (
            <div className="flex flex-1 flex-col overflow-hidden bg-slate-50">
              <div className="flex-1 divide-y divide-slate-200/80 overflow-y-auto">
                {threads.map((t) => {
                  const lastMsg = t.messages[t.messages.length - 1];
                  const isActive = t.localId === activeThread.localId;
                  return (
                    <button
                      key={t.localId}
                      type="button"
                      onClick={() => handleSelectThread(t.localId)}
                      className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-white ${
                        isActive ? "bg-white" : ""
                      }`}
                    >
                      <img
                        src={ETU_POSES.wave}
                        alt="Etu"
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-full bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200/80"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {t.title}
                          </p>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {new Date(t.updatedAt).toLocaleTimeString("tr-TR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {lastMsg?.content}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-slate-200 bg-white p-3">
                <button
                  type="button"
                  onClick={handleNewThread}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-marka px-4 py-2.5 text-sm font-semibold text-marka-fg transition hover:bg-marka-hover"
                >
                  <span>Yeni sohbet başlat</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5 text-sm">
                {activeThread.messages.map((m) => (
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
                  <div className="flex items-end justify-start gap-2">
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
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Destek penceresini kapat" : "Etudya Destek asistanını aç"}
        className={
          open
            ? "flex h-12 w-12 items-center justify-center rounded-full bg-marka text-marka-fg shadow-lg transition hover:bg-marka-hover active:scale-95"
            : "flex h-12 items-center gap-2 rounded-full bg-marka px-4 text-sm font-semibold text-marka-fg shadow-lg transition hover:bg-marka-hover active:scale-95"
        }
      >
        {open ? (
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18 18 6M6 6l12 12"
            />
          </svg>
        ) : (
          <>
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
                d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
              />
            </svg>
            <span className="hidden sm:inline">Destek</span>
          </>
        )}
      </button>
    </div>
  );
}
