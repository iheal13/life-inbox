"use client";

import { motion } from "motion/react";
import { ArrowRight, History, LayoutGrid, Mail, Orbit, Sparkles } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/lib/store";
import { EXPERIMENTAL_LABEL, EXPERIMENTAL_NOTICE } from "@/lib/version";

const FEATURES = [
  {
    icon: <Sparkles size={18} />,
    title: "Captura sin pensar",
    text: "Un espacio vacío y un globo de texto. Escribe lo que tengas en mente y suéltalo: se convierte en una burbuja de luz del color de su categoría.",
    img: "/shots/capture.jpg",
  },
  {
    icon: <LayoutGrid size={18} />,
    title: "Se organiza solo",
    text: "Cada pensamiento se clasifica automáticamente: pendiente, idea, promesa, recuerdo, aprendizaje, oportunidad… con tema, prioridad y fecha.",
    img: "/shots/clarity.jpg",
  },
  {
    icon: <Orbit size={18} />,
    title: "Mind Space",
    text: "Tu universo mental: las ideas se conectan como una red neuronal por categoría y similitud. Explóralo y mira cómo creció tu mente en el tiempo.",
    img: "/shots/space.jpg",
  },
  {
    icon: <History size={18} />,
    title: "Life Recap",
    text: "Una mirada retrospectiva para descubrir patrones, intereses, logros y cambios en cada etapa de tu vida.",
    img: "/shots/recap.jpg",
  },
];

export default function Auth({ onLocalFallback }: { onLocalFallback: () => void }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [guest, setGuest] = useState(false);

  // Anonymous Supabase user: a real auth.users row with its own uid, so RLS isolates its data.
  // If anonymous sign-in is unavailable, fall back to a browser-only demo so the app is always testable.
  async function tryAsGuest() {
    setGuest(true);
    const { error } = await supabase().auth.signInAnonymously();
    if (error) onLocalFallback();
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setState("sending");
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setState("error");
      setMsg(error.message);
    } else setState("sent");
  }

  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative flex min-h-[100svh] flex-col items-center justify-center px-4 py-16 text-center">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-2xl">
          <span className="relative mx-auto mb-7 grid h-14 w-14 place-items-center">
            <span className="absolute inset-0 rounded-full bg-gradient-to-br from-[#a8b4ff] to-[#00a888] opacity-80 blur-[12px]" />
            <span className="relative h-6 w-6 rounded-full bg-white shadow-[0_0_24px_white]" />
          </span>
          <p className="text-sm font-medium tracking-wide text-ink-2">Life Inbox</p>
          <span className="mt-2 inline-block rounded-full border border-[#d28e05]/50 bg-[#d28e05]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#f2c45a]">
            {EXPERIMENTAL_LABEL}
          </span>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">
            <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">Empty your mind.</span>{" "}
            <span className="bg-gradient-to-r from-[#9887ef] via-[#a8b4ff] to-[#00a888] bg-clip-text text-transparent">Find clarity.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-ink-2 sm:text-lg">
            El lugar único para todo lo que tienes en mente. Ideas, pendientes, promesas, recuerdos y aprendizajes se
            organizan solos y se conectan en tu universo mental. <span className="text-ink">Primero captura, el orden viene después.</span>
          </p>

          <div className="mt-9 flex flex-col items-center gap-4">
            <motion.button
              onClick={tryAsGuest}
              disabled={guest}
              whileTap={{ scale: 0.97 }}
              className="flex items-center gap-2 rounded-full bg-gradient-to-br from-[#a8b4ff] to-[#9887ef] px-7 py-3.5 text-base font-medium text-[#0b0b12] shadow-[0_0_40px_rgba(168,180,255,.45)] transition hover:shadow-[0_0_60px_rgba(168,180,255,.65)] disabled:opacity-70"
            >
              {guest ? "Preparando tu espacio…" : "Probar sin cuenta"} <ArrowRight size={18} />
            </motion.button>
            <p className="text-xs text-ink-3">Sin registro. Tu espacio de prueba es privado.</p>
            <p role="note" className="max-w-md text-xs text-[#f2c45a]/90">{EXPERIMENTAL_NOTICE}</p>
          </div>

          <div className="mx-auto mt-10 w-full max-w-md">
            {state === "sent" ? (
              <div className="glass rounded-3xl p-5 text-sm text-ink-2">
                <Mail className="mx-auto mb-2 text-[#a8b4ff]" size={20} />
                Te enviamos un enlace mágico a <b className="text-ink">{email}</b>. Ábrelo para entrar a tu espacio.
              </div>
            ) : (
              <>
                <p className="mb-2 text-xs text-ink-3">¿Quieres guardar tu mente en tu cuenta? Entra con tu correo:</p>
                <form onSubmit={send} className="glass flex items-center gap-2 rounded-full p-1.5 pl-5">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3"
                  />
                  <button
                    disabled={state === "sending"}
                    className="rounded-full bg-white/10 px-4 py-2 text-sm text-ink transition hover:bg-white/15 disabled:opacity-60"
                  >
                    {state === "sending" ? "Enviando…" : "Enviar enlace"}
                  </button>
                </form>
              </>
            )}
            {state === "error" && <p className="mt-3 text-sm text-[#eb6263]">{msg}</p>}
          </div>
        </motion.div>
        <motion.p
          className="absolute bottom-6 text-xs text-ink-3"
          animate={{ opacity: [0.4, 1, 0.4], y: [0, 4, 0] }}
          transition={{ duration: 2.4, repeat: Infinity }}
        >
          Descubre cómo funciona ↓
        </motion.p>
      </section>

      {/* Features */}
      <section className="relative mx-auto max-w-6xl space-y-24 px-4 pb-24 sm:px-8">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.7 }}
            className={`flex flex-col items-center gap-8 md:flex-row ${i % 2 ? "md:flex-row-reverse" : ""}`}
          >
            <div className="md:w-1/3">
              <span className="glass inline-grid h-10 w-10 place-items-center rounded-full text-[#a8b4ff]">{f.icon}</span>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">{f.title}</h2>
              <p className="mt-3 text-ink-2">{f.text}</p>
            </div>
            <div className="glass overflow-hidden rounded-3xl p-1.5 shadow-[0_30px_100px_rgba(0,0,0,.6)] md:w-2/3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.img} alt={`Vista ${f.title} de Life Inbox`} className="w-full rounded-[20px]" loading="lazy" />
            </div>
          </motion.div>
        ))}

        <div className="flex flex-col items-center pt-4 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">Tu mente, en un solo lugar.</h2>
          <p className="mt-2 text-ink-2">Deja de repartir tus pensamientos entre notas, apps y recordatorios.</p>
          <button
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              tryAsGuest();
            }}
            disabled={guest}
            className="mt-6 flex items-center gap-2 rounded-full bg-gradient-to-br from-[#a8b4ff] to-[#9887ef] px-7 py-3.5 font-medium text-[#0b0b12] shadow-[0_0_40px_rgba(168,180,255,.45)] disabled:opacity-70"
          >
            Probar sin cuenta <ArrowRight size={18} />
          </button>
        </div>
      </section>
    </div>
  );
}
