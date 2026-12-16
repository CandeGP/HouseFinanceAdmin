"use client";

import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { userMessage } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { TUTORIALS } from "@/lib/tutorials";
import { INVITE_KEY } from "./Auth";
import { CardForm } from "./CardForm";
import { ThemePicker } from "./ThemePicker";
import { Card, fieldClass, primaryButton } from "./ui";

const step = "text-xs font-bold tracking-[0.08em] text-muted";
const secondary = "py-3 text-center font-semibold text-accent";
const storedCode = () => {
  try {
    return localStorage.getItem(INVITE_KEY) ?? "";
  } catch {
    return "";
  }
};

/** Cuenta sin hogar: crear uno o unirse con el código de la pareja. */
export function HouseholdSetup({ user, onDone }: { user: User; onDone: (created: boolean) => void }) {
  const [code, setCode] = useState(storedCode);
  const [joining, setJoining] = useState(() => storedCode() !== "");
  const [name, setName] = useState(() => String(user.user_metadata.full_name ?? "").split(" ")[0]);
  const [household, setHousehold] = useState("Nuestro hogar");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (joining && !code.trim()) return setError("Escribe el código de invitación");
    if (!joining && !household.trim()) return setError("Ponle un nombre al hogar");
    if (!name.trim()) return setError("Escribe tu nombre");
    setBusy(true);
    setError(null);
    const { error: failed } = joining
      ? await supabase.rpc("accept_invite", { p_code: code.trim().toUpperCase(), p_display_name: name.trim() })
      : await supabase.rpc("create_household", { p_name: household.trim(), p_display_name: name.trim() });
    setBusy(false);
    if (failed) return setError(userMessage(failed.message));
    try {
      localStorage.removeItem(INVITE_KEY);
    } catch {
      // Nada que limpiar.
    }
    onDone(!joining);
  }

  const choice = (on: boolean, title: string, text: string, value: boolean) => (
    <button type="button" role="radio" aria-checked={on} onClick={() => { setJoining(value); setError(null); }}
      className={`rounded-2xl border bg-card p-4 text-left ${on ? "border-2 border-accent" : "border-line"}`}>
      <span className="block font-bold">{title}</span>
      <span className="block text-sm text-muted">{text}</span>
    </button>
  );

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-md flex-col gap-3">
      <p className={step}>CONFIGURACIÓN INICIAL</p>
      <h1 className="text-3xl font-bold tracking-[-0.03em]">Configura tu hogar</h1>
      <p className="text-muted">
        {joining ? "Pega el código que te compartió tu pareja." : "Crea el espacio compartido y luego invita a tu pareja con un código."}
      </p>
      {choice(!joining, "Crear un hogar nuevo", "Después invitas a tu pareja con un código.", false)}
      {choice(joining, "Unirme con un código", "Mi pareja ya creó el hogar.", true)}
      <input className={fieldClass} aria-label="Tu nombre" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} />
      {joining ? (
        <input className={fieldClass} aria-label="Código de invitación" placeholder="Código de invitación" autoCapitalize="characters"
          autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
      ) : (
        <input className={fieldClass} aria-label="Nombre del hogar" placeholder="Nombre del hogar" value={household}
          onChange={(e) => setHousehold(e.target.value)} />
      )}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <button className={primaryButton} disabled={busy}>{busy ? "Un momento…" : joining ? "Unirme" : "Crear hogar"}</button>
      <button type="button" className={secondary} onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
    </form>
  );
}

/** Quien acaba de crear su hogar: primera tarjeta, apariencia y cómo usar el botón «+». */
export function FirstRun({ onFinish }: { onFinish: () => void }) {
  const [current, setCurrent] = useState(0);
  if (current === 0) {
    return (
      <div className="mx-auto max-w-md">
        <p className={step}>PASO 1 DE 3</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em]">Agrega tu primera tarjeta</h1>
        <p className="mb-4 mt-2 text-muted">Con el corte y el pago te decimos cuándo pagar. Puedes cambiarlo después.</p>
        <CardForm id={null} onDone={() => setCurrent(1)} />
        <button className={`${secondary} w-full`} onClick={() => setCurrent(1)}>Omitir por ahora</button>
      </div>
    );
  }
  if (current === 1) {
    return (
      <div className="mx-auto max-w-md">
        <p className={step}>PASO 2 DE 3</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em]">Hazla tuya</h1>
        <p className="my-3 text-muted">Elige cómo se ve. Puedes cambiarlo en Cuenta.</p>
        <ThemePicker />
        <button className={`${primaryButton} mt-6 w-full`} onClick={() => setCurrent(2)}>Terminar</button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md text-center">
      <p className={step}>PASO 3 DE 3</p>
      <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em]">Todo listo</h1>
      <p className="mt-3 text-muted">Tu hogar está listo. Este botón será tu mejor amigo:</p>
      <Card className="mt-4 !p-5 text-left">
        <p className="font-bold">El botón «+»</p>
        <p className="mt-1">Tócalo para registrar un gasto, un pago o un préstamo. Desde Gastos, pestaña Efectivo, registra un pago.</p>
      </Card>
      <button className={`${primaryButton} mt-6 w-full`} onClick={onFinish}>Ir al Resumen</button>
      <Link href="/cuenta/tutoriales" onClick={onFinish} className={`${secondary} block`}>Ver tutoriales</Link>
    </div>
  );
}

/** Primera vez en la web o la app instalada: recorrido por los tutoriales, uno por pantalla. */
export function Tour({ onFinish }: { onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const tutorial = TUTORIALS[index];
  const last = index === TUTORIALS.length - 1;
  return (
    <div className="mx-auto flex max-w-md flex-col">
      <p className={step}>CÓMO SE USA · {index + 1} DE {TUTORIALS.length}</p>
      <Card className="mt-3 !p-5">
        <h1 className="text-2xl font-bold tracking-[-0.02em]">{tutorial.title}</h1>
        <p className="mt-1 text-muted">{tutorial.summary}</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5">
          {tutorial.steps.map((text) => <li key={text}>{text}</li>)}
        </ol>
      </Card>
      <button className={`${primaryButton} mt-5`} onClick={() => (last ? onFinish() : setIndex(index + 1))}>
        {last ? "Empezar" : "Siguiente"}
      </button>
      {index > 0 ? <button className={secondary} onClick={() => setIndex(index - 1)}>Anterior</button> : null}
      {last ? null : <button className={secondary} onClick={onFinish}>Omitir</button>}
    </div>
  );
}
