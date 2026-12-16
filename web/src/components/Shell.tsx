"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { loadFinance, type Finance } from "@/lib/data";
import { signInThroughRateLimit } from "@/lib/login";
import { configured, supabase } from "@/lib/supabase";
import { Dock } from "./Dock";
import { applyTheme, currentTheme } from "@/lib/theme";
import { Card, fieldClass, primaryButton } from "./ui";

export type Scope = "mine" | "both";

interface FinanceContext {
  finance: Finance;
  uid: string;
  scope: Scope;
  /** Hogar de una sola persona: sin «Míos | Ambos» ni textos de pareja. */
  solo: boolean;
  reload: () => void;
}

const Ctx = createContext<FinanceContext | null>(null);

export function useFinance(): FinanceContext {
  const value = useContext(Ctx);
  if (!value) throw new Error("useFinance se usa solo dentro de Shell");
  return value;
}

/** Puerta de acceso: sin configuración o sin sesión muestra su pantalla; con sesión carga los datos. */
export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (pathname === "/descargar") return <>{children}</>; // página pública: no pide sesión
  if (!configured) return <Setup />;
  if (session === undefined) return null;
  if (!session) return <Login />;
  return <Workspace uid={session.user.id}>{children}</Workspace>;
}

function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">{children}</main>;
}

function Setup() {
  return (
    <Centered>
      <Card>
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Falta configurar Supabase</h1>
        <p className="mt-2 text-muted">
          Copia <code>web/.env.example</code> a <code>web/.env.local</code> y completa la URL y la llave
          pública (<code>npx supabase status</code>).
        </p>
      </Card>
    </Centered>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setError(await signInThroughRateLimit(email, password));
    setBusy(false);
  }

  async function google() {
    setError(null);
    const { error: failed } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (failed) setError("No se pudo entrar con Google. Intenta otra vez.");
  }

  return (
    <Centered>
      <h1 className="text-[44px] font-bold leading-[0.95] tracking-[-0.05em] [word-spacing:0.08em]">Finanzas en pareja</h1>
      <p className="-mt-3 text-lg text-muted">Inicia sesión con tu cuenta de la app.</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className={fieldClass} type="email" name="email" placeholder="Correo" autoComplete="email" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input className={fieldClass} type="password" name="password" placeholder="Contraseña" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        <button className={primaryButton} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
      {process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "true" ? (
        <button onClick={google} className="rounded-full border border-line bg-card px-4 py-3 font-semibold shadow-btn">
          Continuar con Google
        </button>
      ) : null}
    </Centered>
  );
}

// Pantallas de captura: sin barra inferior ni «Míos | Ambos».
const FORMS = ["/gasto", "/pago", "/tarjeta", "/pagar"];

const LINKS = [
  { href: "/", label: "Resumen" },
  { href: "/gastos", label: "Gastos" },
  { href: "/efectivo", label: "Efectivo" },
  { href: "/tarjetas", label: "Tarjetas" },
  { href: "/meses", label: "Compras a meses" },
  { href: "/gasto", label: "+ Gasto" },
  { href: "/cuenta", label: "Cuenta" },
];

function Workspace({ uid, children }: { uid: string; children: ReactNode }) {
  const pathname = usePathname();
  const [finance, setFinance] = useState<Finance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("mine");

  const reload = useCallback(() => {
    setError(null);
    loadFinance().then(setFinance).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(reload, [reload]);
  // La etiqueta theme-color vuelve a la de fábrica al recargar: se le repone el tema guardado.
  useEffect(() => applyTheme(currentTheme()), [pathname]);
  const household = finance?.members.find((m) => m.user_id === uid)?.household_id;
  const solo = finance ? finance.members.filter((m) => m.household_id === household).length < 2 : false;

  return (
    // En angosto el espacio de abajo es el de la barra flotante.
    <div className="mx-auto flow-root max-w-[1200px] px-4 pb-32 sm:px-6 md:pb-16">
      {/* En angosto los enlaces van en la barra inferior; arriba solo queda «Míos | Ambos». */}
      <nav className="mt-3 flex items-center justify-end gap-3 md:sticky md:top-4 md:z-10 md:mt-4 md:justify-between md:rounded-3xl md:border md:border-line md:bg-card md:px-8 md:py-4 md:shadow-nav md:backdrop-blur">
        <div className="hidden gap-6 md:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href}
              className={`text-base font-semibold ${pathname === link.href ? "text-accent" : "text-ink"}`}>
              {link.label}
            </Link>
          ))}
        </div>
        {solo || FORMS.includes(pathname) || pathname.startsWith("/cuenta") ? null : (
          <div className="flex rounded-full bg-mist p-1 text-sm font-semibold">
            {(["mine", "both"] as const).map((value) => (
              <button key={value} onClick={() => setScope(value)} aria-pressed={scope === value}
                className={`rounded-full px-4 py-2 md:px-3 md:py-1 ${scope === value ? "bg-card-solid shadow-btn" : "text-muted"}`}>
                {value === "mine" ? "Míos" : "Ambos"}
              </button>
            ))}
          </div>
        )}
      </nav>

      <main className="mt-6 md:mt-12">
        {error ? (
          <Card>
            <p className="font-semibold">No se pudieron cargar los datos</p>
            <p className="mt-1 text-muted">{error}</p>
            <button className={`${primaryButton} mt-4`} onClick={reload}>Reintentar</button>
          </Card>
        ) : finance && !household ? (
          <Card>
            <p className="font-semibold">Esta cuenta todavía no tiene hogar</p>
            <p className="mt-1 text-muted">
              Créalo o únete con un código desde la app de Android. Si ya tenías uno, sal y entra con el correo de siempre.
            </p>
            <button className={`${primaryButton} mt-4`} onClick={() => supabase.auth.signOut()}>Salir</button>
          </Card>
        ) : finance ? (
          <Ctx.Provider value={{ finance, uid, scope, solo, reload }}>{children}</Ctx.Provider>
        ) : (
          <p className="text-muted">Cargando…</p>
        )}
      </main>
      {FORMS.includes(pathname) ? null : <Dock />}
    </div>
  );
}
