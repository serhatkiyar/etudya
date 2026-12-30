import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useLocation } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { useAuthStore } from "@/store/authStore";
import { ROLE_IDS } from "@/types";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt?: number;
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
const FALLBACK_WIDGET_USER_ID = 1;
const STORAGE_KEY = "etudya_etu_threads_v2";
const LEGACY_STORAGE_KEY = "etudya_etu_threads_v1";

// NN/g (5 Qualities of Site-Specific AI Chatbots): AI kimliği ve kapsamı ilk satırda açık.
const WELCOME_TEXT =
  "Merhaba, Etudya Yapay Zeka Asistanı **Etu** ile konuşuyorsun. Özel ders, rezervasyon, ödeme ve hesap sorularında yardımcı olabilirim.";

const TUTOR_PROMPTS = [
  "İlanım ne zaman onaylanır?",
  "Ödeme ve IBAN süreci nasıl işler?",
  "Ders saatini nasıl değiştiririm?",
] as const;

const LESSON_PROMPTS = [
  "Dersimi nasıl ertelerim?",
  "İptal ve iade kuralları neler?",
  "Canlı derse nasıl katılırım?",
] as const;

const DISCOVERY_PROMPTS = [
  "Özel ders nasıl alırım?",
  "İlk ders ücretsiz mi?",
  "İptal ve iade kuralları neler?",
] as const;

/** NN/g Prompt Suggestions: genel yerine sayfa ve role özel başlangıç soruları. */
function getContextualPrompts(
  pathname: string,
  roleId?: number
): readonly string[] {
  if (
    roleId === ROLE_IDS.TUTOR ||
    pathname.startsWith("/profil") ||
    pathname.startsWith("/takvim") ||
    pathname.startsWith("/ogrenciler") ||
    pathname.startsWith("/analizler") ||
    pathname.startsWith("/ilanimi-one-cikar") ||
    pathname.startsWith("/ilanini-olustur")
  ) {
    return TUTOR_PROMPTS;
  }
  if (
    pathname.startsWith("/ders-talepleri") ||
    pathname.startsWith("/dersler")
  ) {
    return LESSON_PROMPTS;
  }
  return DISCOVERY_PROMPTS;
}

function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    content: WELCOME_TEXT,
    createdAt: Date.now(),
  };
}

function createThread(): ChatThread {
  return {
    localId: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    convId: null,
    title: "Yeni Sohbet",
    updatedAt: Date.now(),
    messages: [createWelcomeMessage()],
  };
}

function loadThreads(): ChatThread[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [createThread()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((t: ChatThread) => ({
        ...t,
        title: t.title === "Yeni sohbet" ? "Yeni Sohbet" : t.title,
        messages: Array.isArray(t.messages)
          ? t.messages.map((m) =>
              m.id === "welcome" ? { ...m, content: WELCOME_TEXT } : m
            )
          : [createWelcomeMessage()],
      }));
    }
  } catch {
    // ignore storage errors
  }
  return [createThread()];
}

function formatRelativeTime(ts: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return "Az önce";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} dk`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} sa`;
  const days = Math.floor(hours / 24);
  return `${days} g`;
}

function summarizeTitle(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 28) return clean;
  return `${clean.slice(0, 27).trimEnd()}…`;
}

/** `**kalın**` parçalarını güvenli JSX olarak çizer (HTML inject etmez). */
function renderFormattedText(content: string): ReactNode {
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

type PatiMood = "idle" | "hover" | "thinking" | "writing" | "happy";

/** Etudya AI asistanı maskot avatarı (dairesel PNG). */
function PatiAvatar({
  mood = "idle",
  className = "h-8 w-8",
}: {
  mood?: PatiMood;
  className?: string;
}) {
  return (
    <img
      src={`/pati/${mood}.png`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} shrink-0 rounded-full object-cover shadow-sm ring-1 ring-white/25`}
    />
  );
}

export function SupportChatWidget() {
  const { pathname } = useLocation();
  const authUser = useAuthStore((s) => s.user);
  const widgetUserId = authUser?.id ?? FALLBACK_WIDGET_USER_ID;
  const prompts = getContextualPrompts(pathname, authUser?.role_id);

  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads());
  const [activeId, setActiveId] = useState<string>(
    () => loadThreads()[0].localId
  );
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [minimizedUnread, setMinimizedUnread] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [launcherHover, setLauncherHover] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [hiddenTabUnread, setHiddenTabUnread] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const savedTitleRef = useRef<string | null>(null);

  const activeThread =
    threads.find((t) => t.localId === activeId) ?? threads[0];

  const hasUserMessages = activeThread.messages.some((m) => m.role === "user");

  // Thread kalıcılığı (rota değişimlerinde korunur — NN/g guideline).
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 15)));
    } catch {
      // ignore storage quota errors
    }
  }, [threads]);

  // Göreli zaman etiketlerini (Az önce · 2 dk · 3 sa) 30 saniyede bir tazele.
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Yeni mesaj geldiğinde en alta kaydır.
  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeThread.messages, loading, open]);

  // Dışarı tıklanınca sohbet menüsünü kapat; Escape ile paneli kapat.
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menuOpen) {
        setMenuOpen(false);
      } else if (open) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, menuOpen]);

  // NN/g Indicators & Notifications: yalnız sekme arka plandayken (`document.hidden`)
  // tek, statik `(1) ...` ön eki koy (asla yanıp sönen/dönen başlık yok).
  useEffect(() => {
    if (!hiddenTabUnread) {
      if (savedTitleRef.current !== null) {
        document.title = savedTitleRef.current;
        savedTitleRef.current = null;
      }
      return;
    }
    if (savedTitleRef.current === null) {
      savedTitleRef.current = document.title;
    }
    document.title = `(1) ${savedTitleRef.current}`;

    const clearOnReturn = () => {
      if (!document.hidden) {
        setHiddenTabUnread(false);
      }
    };
    document.addEventListener("visibilitychange", clearOnReturn);
    window.addEventListener("focus", clearOnReturn);
    return () => {
      document.removeEventListener("visibilitychange", clearOnReturn);
      window.removeEventListener("focus", clearOnReturn);
    };
  }, [hiddenTabUnread]);

  useEffect(() => {
    return () => {
      if (savedTitleRef.current !== null) {
        document.title = savedTitleRef.current;
      }
    };
  }, []);

  // Canlı ders odasında, yönetim panelinde, /etu sayfasında ve dikkat dağıtmayan
  // fiyatlandırma / ödeme akışında sohbet bileşenini gizle.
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
    setMenuOpen(false);
    setOpen(true);
    setMinimizedUnread(false);
    setInput("");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function handleSelectThread(localId: string) {
    if (loading) return;
    setActiveId(localId);
    setMenuOpen(false);
    setOpen(true);
    setMinimizedUnread(false);
  }

  function openPanel() {
    setOpen(true);
    setMenuOpen(false);
    setMinimizedUnread(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function minimizePanel() {
    setOpen(false);
    setMenuOpen(false);
  }

  async function ensureConversation(thread: ChatThread): Promise<number> {
    if (thread.convId !== null) return thread.convId;
    const res = await fetch(`${SUPPORT_API_BASE}/conversations/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: widgetUserId }),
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

  async function sendText(rawText: string) {
    const text = rawText.trim();
    if (!text || loading) return;

    const current = activeThread;
    const targetId = current.localId;

    setInput("");
    setMenuOpen(false);
    setOpen(true);
    setMinimizedUnread(false);

    const now = Date.now();
    updateThread(targetId, (t) => ({
      ...t,
      title:
        t.title === "Yeni Sohbet" || t.title === "Yeni sohbet"
          ? summarizeTitle(text)
          : t.title,
      updatedAt: now,
      messages: [
        ...t.messages,
        { id: `u-${now}`, role: "user", content: text, createdAt: now },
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
              createdAt: Date.now(),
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
      const replyTs = Date.now();
      updateThread(targetId, (t) => ({
        ...t,
        updatedAt: replyTs,
        messages: [
          ...t.messages,
          {
            id: `a-${replyTs}`,
            role: "assistant",
            createdAt: replyTs,
            content: data.reply || "Şu an yanıt veremiyorum.",
            escalated: data.status === "ESCALATED",
            resolved: data.status === "RESOLVED",
          },
        ],
      }));
      if (document.hidden) {
        setHiddenTabUnread(true);
      }
      if (!openRef.current) {
        setMinimizedUnread(true);
      }
    } catch {
      updateThread(targetId, (t) => ({
        ...t,
        updatedAt: Date.now(),
        messages: [
          ...t.messages,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            createdAt: Date.now(),
            content:
              "Şu an bağlantı kuramadım. İstersen doğrudan destek ekibimize yazabilirsin.",
            isError: true,
          },
        ],
      }));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim()) {
      if (!open) openPanel();
      return;
    }
    void sendText(input);
  }

  const desktopWidth = open ? "md:w-[420px]" : "md:w-auto";

  const placeholderText = hasUserMessages
    ? "Mesaj..."
    : "Ne isterseniz sorabilirsiniz...";

  const hasText = input.trim().length > 0;

  return (
    <div
      ref={rootRef}
      className={`fixed bottom-[76px] right-3 z-50 flex flex-col items-end transition-[width] duration-300 ease-out md:bottom-5 md:left-auto md:right-5 ${
        open ? "left-3 w-auto" : "w-auto"
      } ${desktopWidth}`}
    >
      {/* ── 1. AÇIK SOHBET CAM PANELİ (NN/g okunabilir nötr füme cam) ── */}
      {open && (
        <section
          role="dialog"
          aria-label="Etu - Etudya Yapay Zeka Asistanı"
          className="etu-glass-panel etu-panel-in relative mb-2.5 flex h-[min(470px,calc(100dvh-200px))] w-full flex-col overflow-hidden rounded-[24px] text-white"
        >
          {/* Üst çubuk: sol sohbet seçici + sağ küçült oku */}
          <header className="relative z-10 flex shrink-0 items-center justify-between px-4 pb-2 pt-3.5">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <PatiAvatar
                mood={loading ? "thinking" : "idle"}
                className="h-8 w-8"
              />
              <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">
                {activeThread.title}
              </span>
              <svg
                className={`h-4 w-4 shrink-0 text-white/85 transition-transform duration-200 ${
                  menuOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m19.5 8.25-7.5 7.5-7.5-7.5"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={minimizePanel}
              aria-label="Sohbeti küçült"
              title="Küçült"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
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
                  d="m19.5 8.25-7.5 7.5-7.5-7.5"
                />
              </svg>
            </button>
          </header>

          {/* Yüzen beyaz sohbet geçmişi + insan desteği menüsü (tam opak beyaz) */}
          {menuOpen && (
            <div
              role="menu"
              aria-label="Sohbet geçmişi"
              className="etu-panel-in absolute left-3.5 top-14 z-30 w-[264px] max-w-[calc(100%-1.75rem)] overflow-hidden rounded-[18px] bg-white text-slate-900 shadow-[0_14px_38px_rgba(15,23,42,0.34)] ring-1 ring-slate-200"
            >
              <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
                {threads.map((t) => {
                  const isCurrent = t.localId === activeThread.localId;
                  return (
                    <button
                      key={t.localId}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectThread(t.localId)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition hover:bg-slate-100/80 ${
                        isCurrent
                          ? "bg-slate-100/90 font-medium text-slate-900"
                          : "text-slate-700"
                      }`}
                    >
                      <span className="truncate">{t.title}</span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {formatRelativeTime(t.updatedAt, nowTick)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="divide-y divide-slate-100 border-t border-slate-200/80">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleNewThread}
                  disabled={loading}
                  className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-slate-900 transition hover:bg-slate-100/80 disabled:opacity-50"
                >
                  <svg
                    className="h-4 w-4 text-slate-700"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 4.5v15m7.5-7.5h-15"
                    />
                  </svg>
                  <span>Yeni Sohbet</span>
                </button>
                <Link
                  to={ROUTES.contact}
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900"
                >
                  <span>Destek ekibine yaz</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          )}

          {/* Mesaj alanı — üst kenarda yumuşak solma maskesi */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-5 pt-3 [mask-image:linear-gradient(to_bottom,transparent_0%,black_18px,black_100%)]">
            {activeThread.messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="etu-glass-user-bubble max-w-[82%] rounded-[18px] px-4 py-2.5 text-[15px] leading-snug text-white">
                    <p className="whitespace-pre-wrap break-words">
                      {m.content}
                    </p>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="space-y-2.5 pr-3">
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.55] text-white">
                    {renderFormattedText(m.content)}
                  </p>
                  {m.escalated && (
                    <span className="inline-flex items-center rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-medium text-amber-100 ring-1 ring-amber-300/35">
                      Destek talebi oluşturuldu
                    </span>
                  )}
                  {m.resolved && (
                    <span className="inline-flex items-center rounded-full bg-emerald-400/25 px-2.5 py-0.5 text-xs font-medium text-emerald-100 ring-1 ring-emerald-300/35">
                      Sorun çözüldü
                    </span>
                  )}
                  {(m.isError || m.escalated) && (
                    <div>
                      <Link
                        to={ROUTES.contact}
                        onClick={() => setOpen(false)}
                        className="etu-glass-inline-chip inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition"
                      >
                        <span>Destek ekibine yaz</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Boş/Yeni sohbette sayfa+rol bağlamlı tıklanabilir başlangıç soruları (NN/g) */}
            {!hasUserMessages && !loading && (
              <div
                className="flex flex-col items-start gap-2 pt-1"
                aria-label="Önerilen sorular"
              >
                {prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendText(prompt)}
                    className="etu-glass-inline-chip max-w-full rounded-full px-3.5 py-2 text-left text-sm font-medium text-white transition active:scale-[0.98]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Yanıt bekleniyor: sol hizalı cam kapsül içinde yazan maskot + 3 nokta */}
            {loading && (
              <div
                className="flex items-center gap-2"
                role="status"
                aria-label="Etu yanıt hazırlıyor"
              >
                <PatiAvatar mood="writing" className="h-7 w-7" />
                <div className="etu-glass-typing inline-flex items-center gap-1.5 rounded-full px-3.5 py-2.5">
                  <span
                    className="etu-dot h-1.5 w-1.5 rounded-full bg-white"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="etu-dot h-1.5 w-1.5 rounded-full bg-white"
                    style={{ animationDelay: "160ms" }}
                  />
                  <span
                    className="etu-dot h-1.5 w-1.5 rounded-full bg-white"
                    style={{ animationDelay: "320ms" }}
                  />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </section>
      )}

      {/* ── 2. KAPALI YUVARLAK MASKOT BAŞLATICI (masaüstü + mobil) ── */}
      {!open && (
        <button
          type="button"
          onClick={openPanel}
          onMouseEnter={() => setLauncherHover(true)}
          onMouseLeave={() => setLauncherHover(false)}
          aria-label="Etu yapay zeka asistanını aç"
          className="relative flex h-12 w-12 items-center justify-center rounded-full shadow-[0_8px_24px_rgba(15,23,42,0.22)] ring-2 ring-white transition duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marka focus-visible:ring-offset-2 md:h-14 md:w-14"
        >
          <PatiAvatar
            mood={launcherHover ? "hover" : "idle"}
            className="h-full w-full ring-0"
          />
          {minimizedUnread && (
            <span
              className="absolute right-0 top-0 h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </button>
      )}

      {/* ── 4B. YÜZEN BEYAZ GİRİŞ KAPSÜLÜ (yalnız panel açıkken) ── */}
      {open && (
        <form
          onSubmit={handleSubmit}
          className="etu-input-pill flex h-[52px] w-full items-center gap-2 rounded-full pl-5 pr-2 transition focus-within:ring-2 focus-within:ring-slate-900/15"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={placeholderText}
            aria-label="Etu yapay zeka asistanına sor"
            disabled={loading}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={loading}
            aria-label="Mesajı gönder"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${
              hasText
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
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
                d="M12 19.5v-15m0 0-6.75 6.75M12 4.5l6.75 6.75"
              />
            </svg>
          </button>
        </form>
      )}

      {/* Gizlilik satırı */}
      {open && (
        <div className="mt-1.5 flex w-full justify-center">
          <p className="rounded-full bg-white/90 px-3 py-0.5 text-center text-[11px] text-slate-600 shadow-sm ring-1 ring-slate-900/5 backdrop-blur-md">
            Sohbet ederek{" "}
            <Link
              to={ROUTES.privacy}
              className="underline underline-offset-2 transition hover:text-slate-900"
            >
              Gizlilik Politikamızı
            </Link>{" "}
            kabul etmiş olursun.
          </p>
        </div>
      )}
    </div>
  );
}
