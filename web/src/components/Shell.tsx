"use client";

import { LockGate } from "@/components/LockGate";
import { listenInstall } from "@/lib/install";
import { clearOffline, flushQueue, loadSnapshot, queuedExpenses, saveSnapshot } from "@/lib/offline";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { loadFinance, type Finance } from "@/lib/data";
import { configured, supabase } from "@/lib/supabase";
import { Dock } from "./Dock";
import { applyTheme, currentTheme } from "@/lib/theme";
import { Auth, Centered } from "./Auth";
import { FirstRun, HouseholdSetup, Tour } from "./Onboarding";
import { Card, primaryButton } from "./ui";

export type Scope = "mine" | "both";

interface FinanceContext {
  finance: Finance;
  uid: string;
  scope: Scope;
  /** Hogar de una sola persona: sin «Míos | Ambos» ni textos de pareja. */
  solo: boolean;
  setScope: (scope: Scope) => void;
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

  useEffect(listenInstall, []);
  // Sin conexión la app abre con lo ya visitado; el service worker solo se registra en producción.
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") clearOffline(); });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (pathname === "/descargar") return <>{children}</>; // página pública: no pide sesión
  if (!configured) return <Setup />;
  if (session === undefined) return null;
  if (!session) return <Auth />;
  return (
    <LockGate key={session.user.id}>
      <Workspace user={session.user}>{children}</Workspace>
    </LockGate>
  );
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

// Pantallas de captura: sin barra inferior ni «Míos | Ambos».
// Formularios sin barra flotante, como en Android; el detalle de tarjeta sí la conserva.
const FORMS = ["/gasto", "/pago", "/tarjeta", "/pagar", "/estado"];
const TITLE_ROW_SCOPE = ["/", "/gastos", "/efectivo", "/meses"];

/** «Míos | Ambos»: lo que ves es solo tuyo o de los dos. Oculto en cuentas de una sola persona. */
function ScopeToggleView({ scope, onScope, className = "", compact = false }: {
  scope: Scope; onScope: (scope: Scope) => void; className?: string; compact?: boolean;
}) {
  return (
    <div className={`flex rounded-full bg-mist p-1 text-sm font-semibold ${className}`}>
      {(["mine", "both"] as const).map((value) => (
        <button key={value} onClick={() => onScope(value)} aria-pressed={scope === value}
          className={`rounded-full md:px-3 md:py-1 ${compact ? "px-2.5 py-1.5 text-[13px]" : "px-4 py-2"} ${scope === value ? "bg-card-solid shadow-btn" : "text-muted"}`}>
          {value === "mine" ? "Míos" : "Ambos"}
        </button>
      ))}
    </div>
  );
}

/** Para las páginas (dentro del contexto): se oculta en cuentas de una sola persona. */
export function ScopeToggle(props: { className?: string; compact?: boolean }) {
  const { scope, setScope, solo } = useFinance();
  return solo ? null : <ScopeToggleView scope={scope} onScope={setScope} {...props} />;
}

const LINKS = [
  { href: "/", label: "Resumen" },
  { href: "/gastos", label: "Gastos" },
  { href: "/efectivo", label: "Efectivo" },
  { href: "/tarjetas", label: "Tarjetas" },
  { href: "/meses", label: "Compras a meses" },
  { href: "/gasto", label: "+ Gasto" },
  { href: "/cuenta", label: "Cuenta" },
];

function Workspace({ user, children }: { user: User; children: ReactNode }) {
  const uid = user.id;
  const pathname = usePathname();
  // La marca vive en la cuenta: el recorrido sale una sola vez aunque cambie de dispositivo.
  const [toured, setToured] = useState(Boolean(user.user_metadata.web_tour_seen));
  const [firstRun, setFirstRun] = useState(false);
  const finishTour = () => {
    setToured(true);
    setFirstRun(false);
    supabase.auth.updateUser({ data: { web_tour_seen: true } });
  };
  const [finance, setFinance] = useState<Finance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("mine");
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(() => queuedExpenses().length);

  const reload = useCallback(() => {
    setError(null);
    // Primero se envían los gastos que quedaron esperando; si todo sale bien se cargan los datos al día.
    flushQueue(async (row) => !(await supabase.from("transactions").upsert(row, { onConflict: "id", ignoreDuplicates: true })).error)
      .then(() => setQueued(queuedExpenses().length))
      .then(loadFinance)
      .then((fresh) => { saveSnapshot(uid, fresh); setOffline(false); setFinance(fresh); })
      .catch((e: Error) => {
        const last = loadSnapshot<Finance>(uid);
        if (last) { setOffline(true); setFinance(last); } else setError(e.message);
      });
  }, [uid]);
  useEffect(reload, [reload]);
  useEffect(() => {
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [reload]);
  // La etiqueta theme-color vuelve a la de fábrica al recargar: se le repone el tema guardado.
  useEffect(() => applyTheme(currentTheme()), [pathname]);
  const household = finance?.members.find((m) => m.user_id === uid)?.household_id;
  const solo = finance ? finance.members.filter((m) => m.household_id === household).length < 2 : false;
  // Alta y recorrido ocupan la pantalla: sin navegación que los salte.
  const onboarding = finance !== null && (!household || firstRun || !toured);

  return (
    // En angosto el espacio de abajo es el de la barra flotante.
    <div className="mx-auto flow-root max-w-[1200px] px-4 pb-32 sm:px-6 md:pb-16">
      {/* En angosto los enlaces van en la barra inferior; arriba solo queda «Míos | Ambos». */}
      {onboarding ? null : (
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
          // En Resumen y Gastos (y sus pestañas) el selector va en la fila del título; aquí solo en escritorio.
          <ScopeToggleView scope={scope} onScope={setScope} className={TITLE_ROW_SCOPE.includes(pathname) ? "hidden md:flex" : ""} />
        )}
      </nav>
      )}

      {offline || queued > 0 ? (
        <p role="status" className="mt-3 rounded-2xl border border-line bg-card px-4 py-2 text-sm">
          {offline ? "Sin conexión: ves lo último que se guardó en este dispositivo." : ""}
          {queued > 0 ? ` ${queued} gasto(s) por enviar al volver la conexión.` : ""}
          {offline ? <button className="ml-2 font-semibold text-accent" onClick={reload}>Reintentar</button> : null}
        </p>
      ) : null}

      <main className="mt-6 md:mt-12">
        {error ? (
          <Card>
            <p className="font-semibold">No se pudieron cargar los datos</p>
            <p className="mt-1 text-muted">{error}</p>
            <button className={`${primaryButton} mt-4`} onClick={reload}>Reintentar</button>
          </Card>
        ) : finance && !household ? (
          <HouseholdSetup user={user} onDone={(created) => { setFirstRun(created); setFinance(null); reload(); }} />
        ) : finance ? (
          <Ctx.Provider value={{ finance, uid, scope, solo, setScope, reload }}>
            {firstRun ? <FirstRun onFinish={finishTour} /> : toured ? children : <Tour onFinish={finishTour} />}
          </Ctx.Provider>
        ) : (
          <p className="text-muted">Cargando…</p>
        )}
      </main>
      {onboarding || FORMS.includes(pathname) ? null : <Dock solo={solo} />}
    </div>
  );
}
