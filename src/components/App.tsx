"use client";

import { AnimatePresence, motion } from "motion/react";
import { History, LayoutGrid, LogOut, MoreHorizontal, Orbit, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { localStore, supabase, supabaseEnabled, supabaseStore, type Store } from "@/lib/store";
import { useLifeInbox } from "@/lib/useLifeInbox";
import type { Thought, View } from "@/lib/types";
import { APP_VERSION, EXPERIMENTAL_NOTICE } from "@/lib/version";
import Auth from "./Auth";
import Capture from "./Capture";
import Clarity from "./Clarity";
import MindSpace from "./MindSpace";
import Recap from "./Recap";
import ThoughtPanel from "./ThoughtPanel";

const TABS: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "capture", label: "Capturar", icon: <Sparkles size={15} /> },
  { id: "space", label: "Mind Space", icon: <Orbit size={15} /> },
  { id: "clarity", label: "Claridad", icon: <LayoutGrid size={15} /> },
  { id: "recap", label: "Life Recap", icon: <History size={15} /> },
];

const GUEST_KEY = "life-inbox:local-guest";
function subscribeGuest(cb: () => void) {
  window.addEventListener("li-guest", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("li-guest", cb);
    window.removeEventListener("storage", cb);
  };
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(supabaseEnabled ? undefined : null);
  const localGuest = useSyncExternalStore(subscribeGuest, () => localStorage.getItem(GUEST_KEY) === "1", () => false);
  const setLocalGuest = (v: boolean) => {
    if (v) localStorage.setItem(GUEST_KEY, "1");
    else localStorage.removeItem(GUEST_KEY);
    window.dispatchEvent(new Event("li-guest"));
  };
  const store: Store | null = !supabaseEnabled || localGuest ? localStore : session ? supabaseStore : null;

  useEffect(() => {
    if (!supabaseEnabled) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className="relative h-full">
      <div className="aurora" />
      <div className="stars" />
      {store ? (
        <Shell
          // Remount (fresh in-memory state) whenever the identity changes, e.g. guest → email account
          // in another tab, so one user's thoughts can never linger in another user's session.
          key={localGuest ? "local-guest" : (session?.user.id ?? "local")}
          store={store}
          email={localGuest ? "Invitado (demo local)" : session?.user.is_anonymous ? "Invitado" : (session?.user.email ?? null)}
          onExit={
            localGuest
              ? // Leave the browser-only demo (its data stays in this browser) and go back to the landing.
                { label: "Salir del modo demo", run: () => setLocalGuest(false) }
              : session
                ? {
                    label: "Cerrar sesión",
                    run: () => {
                      // An anonymous user cannot sign back in: signing out abandons that space for good.
                      if (
                        session.user.is_anonymous &&
                        !confirm("Estás como invitado. Si cierras sesión no podrás volver a este espacio. ¿Cerrar sesión de todos modos?")
                      )
                        return;
                      supabase().auth.signOut();
                    },
                  }
                : null
          }
        />
      ) : (
        <Auth onLocalFallback={() => setLocalGuest(true)} />
      )}
    </div>
  );
}

function Shell({
  store,
  email,
  onExit,
}: {
  store: Store;
  email: string | null;
  onExit: { label: string; run: () => void } | null;
}) {
  const inbox = useLifeInbox(store);
  const [view, setView] = useState<View>("capture");
  const [openId, setOpenId] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const open = useCallback((t: Thought) => setOpenId(t.id), []);
  const opened = inbox.thoughts.find((t) => t.id === openId) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA";
      if (typing && !e.altKey) return;
      const n = Number(e.code.replace("Digit", ""));
      if (n >= 1 && n <= 4) {
        e.preventDefault();
        setView(TABS[n - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative flex h-full flex-col">
      <nav className="relative z-30 flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <button onClick={() => setView("capture")} className="flex items-center gap-2.5">
          <span className="relative grid h-7 w-7 place-items-center">
            <span className="absolute inset-0 rounded-full bg-gradient-to-br from-[#a8b4ff] to-[#00a888] opacity-80 blur-[6px]" />
            <span className="relative h-3.5 w-3.5 rounded-full bg-white shadow-[0_0_14px_white]" />
          </span>
          <span className="hidden font-semibold tracking-tight sm:inline">Life Inbox</span>
          <span
            title={EXPERIMENTAL_NOTICE}
            className="rounded-full border border-[#d28e05]/50 bg-[#d28e05]/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#f2c45a]"
          >
            Beta
          </span>
        </button>

        <div className="glass flex rounded-full p-1">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              title={`${t.label} (Alt + ${i + 1})`}
              className={`relative flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition sm:px-4 ${view === t.id ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
            >
              {view === t.id && (
                <motion.span
                  layoutId="tab"
                  className="absolute inset-0 rounded-full bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,.1)]"
                  transition={{ type: "spring", damping: 30, stiffness: 380 }}
                />
              )}
              <span className="relative">{t.icon}</span>
              <span className="relative hidden md:inline">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="relative flex items-center gap-2">
          <span
            className="hidden rounded-full border border-hairline px-2.5 py-1 text-[11px] text-ink-3 lg:inline"
            title={store.mode === "local" ? "Datos guardados en este navegador" : `Sincronizado con Supabase${email ? ` · ${email}` : ""}`}
          >
            {store.mode === "local" ? "Modo local" : "Sincronizado"}
          </span>
          <button onClick={() => setMenu((m) => !m)} className="glass grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:text-ink" aria-label="Menú">
            <MoreHorizontal size={17} />
          </button>
          <AnimatePresence>
            {menu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="absolute right-0 top-11 z-40 w-60 rounded-2xl border border-hairline bg-surface-2/95 p-1.5 shadow-2xl backdrop-blur-xl"
                >
                  {email && <p className="truncate px-3 py-2 text-xs text-ink-3">{email}</p>}
                  <p className="mx-1 mb-1 rounded-xl bg-[#d28e05]/10 px-3 py-2 text-[11px] leading-snug text-[#f2c45a]">
                    v{APP_VERSION} · {EXPERIMENTAL_NOTICE}
                  </p>
                  <MenuItem icon={<Wand2 size={15} />} onClick={() => { inbox.loadExample(); setMenu(false); }}>
                    Cargar mente de ejemplo
                  </MenuItem>
                  <MenuItem
                    icon={<Trash2 size={15} />}
                    danger
                    onClick={() => {
                      if (confirm("¿Borrar todos tus pensamientos y categorías? Esta acción no se puede deshacer.")) inbox.clearAll();
                      setMenu(false);
                    }}
                  >
                    Vaciar todo
                  </MenuItem>
                  {onExit && (
                    <MenuItem
                      icon={<LogOut size={15} />}
                      onClick={() => {
                        setMenu(false);
                        onExit.run();
                      }}
                    >
                      {onExit.label}
                    </MenuItem>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </nav>

      <main className="relative min-h-0 flex-1">
        {inbox.loading ? (
          <div className="grid h-full place-items-center">
            <motion.span
              className="h-3 w-3 rounded-full bg-white"
              animate={{ scale: [1, 1.6, 1], opacity: [0.6, 1, 0.6], boxShadow: ["0 0 10px #fff", "0 0 30px #a8b4ff", "0 0 10px #fff"] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 0.99, filter: "blur(6px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 1.01, filter: "blur(6px)" }}
              transition={{ duration: 0.35 }}
            >
              {view === "capture" && <Capture inbox={inbox} onOpen={open} />}
              {view === "space" && <MindSpace inbox={inbox} onOpen={open} />}
              {view === "clarity" && <Clarity inbox={inbox} onOpen={open} />}
              {view === "recap" && <Recap inbox={inbox} onOpen={open} />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <AnimatePresence>
        {opened && <ThoughtPanel key={opened.id} thought={opened} inbox={inbox} onClose={() => setOpenId(null)} onOpen={open} />}
      </AnimatePresence>

      <AnimatePresence>
        {inbox.error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#eb6263]/40 bg-surface-2 px-4 py-2 text-sm"
          >
            <span className="text-[#eb6263]">No se pudo guardar:</span>
            <span className="max-w-sm truncate text-ink-2">{inbox.error}</span>
            <button onClick={inbox.dismissError} className="text-ink-3 hover:text-ink">Cerrar</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-white/[0.06] ${danger ? "text-ink-2 hover:text-[#eb6263]" : "text-ink-2 hover:text-ink"}`}
    >
      {icon}
      {children}
    </button>
  );
}
