"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { InstallCard } from "@/components/InstallCard";
import { Card, PageTitle, Switch } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { ThemePicker } from "@/components/ThemePicker";
import { clearLock, enableLock, lockEnabled, lockSupported } from "@/lib/lock";

const section = "mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted";

const GENERAL = [
  { href: "/prestamos", label: "Amigos y saldos" },
  { href: "/revisar", label: "Por revisar y duplicados" },
  { href: "/metas", label: "Metas de ahorro" },
  { href: "/cuenta/tutoriales", label: "Tutoriales" },
  { href: "/cuenta/presupuestos", label: "Presupuestos por categoría" },
  { href: "/cuenta/reportes", label: "Reportes: mes contra mes" },
];

export default function Cuenta() {
  const { finance, uid } = useFinance();
  const [installed, setInstalled] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lockOn, setLockOn] = useState(false);
  const [lockAvailable, setLockAvailable] = useState(false);
  const [lockNote, setLockNote] = useState<string | null>(null);
  useEffect(() => {
    setLockOn(lockEnabled());
    lockSupported().then(setLockAvailable);
  }, []);

  const me = finance.members.find((m) => m.user_id === uid);
  const members = finance.members.filter((m) => m.household_id === me?.household_id);

  async function invite() {
    setNotice(null);
    const { data, error } = await supabase.rpc("create_invite", { p_household: me!.household_id });
    if (error) return setNotice("No se pudo crear el código. Intenta de nuevo.");
    setCode(data as string);
  }

  async function toggleLock() {
    setLockNote(null);
    if (lockOn) {
      clearLock();
      return setLockOn(false);
    }
    if (await enableLock()) setLockOn(true);
    else setLockNote("No se pudo activar. Revisa que tengas Face ID, huella o código en este dispositivo.");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code!);
      setNotice("Código copiado");
    } catch {
      setNotice("No se pudo copiar. Mantén presionado el código para copiarlo.");
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Cuenta" />

      <Card>
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full text-xl font-bold text-on-accent [background:var(--accent-grad)]">
            {(me?.display_name ?? "?").slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold">{me?.display_name}</span>
            <span className="block text-sm text-muted">
              Hogar · {members.length} {members.length === 1 ? "integrante" : "integrantes"}
            </span>
          </span>
          {me?.role === "admin" ? (
            <button onClick={invite} className="rounded-full border border-line bg-card px-4 py-2.5 text-sm font-bold">
              {code ? "Otro código" : "Invitar"}
            </button>
          ) : null}
        </div>
        <ul className="mt-3 text-sm text-muted">
          {members.map((m) => (
            <li key={m.user_id}>
              {m.display_name}
              {m.user_id === uid ? " (tú)" : ""} · {m.role === "admin" ? "administrador" : "integrante"}
            </li>
          ))}
        </ul>
        {members.length < 2 ? (
          <p className="mt-2 text-sm text-muted">
            {me?.role === "admin" ? "Falta tu pareja: toca Invitar para generar un código." : "Falta tu pareja."}
          </p>
        ) : null}
        {code ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-3">
              <span className="select-all break-all text-2xl font-bold tracking-wider">{code}</span>
              <button onClick={copy} className="shrink-0 py-2 font-semibold text-accent">Copiar código</button>
            </div>
            <p className="text-sm text-muted">El código sirve una sola vez y vence en 7 días.</p>
          </div>
        ) : null}
        {notice ? <p className="mt-2 text-sm text-muted">{notice}</p> : null}
      </Card>

      <Link href="/cuenta/configuracion" className="mt-4 block">
        <Card className="flex min-h-14 items-center gap-3 !p-4 font-semibold">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2.8 2.8-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3h-4v-.2a1.6 1.6 0 0 0-2.8-1.4l-.1.1-2.8-2.8.1-.1a1.6 1.6 0 0 0-1.1-2.7H3v-4h.2a1.6 1.6 0 0 0 1.4-2.8l-.1-.1 2.8-2.8.1.1a1.6 1.6 0 0 0 2.7-1.1V3h4v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1 2.8 2.8-.1.1a1.6 1.6 0 0 0 1.1 2.7h.3v4h-.2a1.6 1.6 0 0 0-1.4 1.2z" />
          </svg>
          <span className="flex-1">Configuración</span>
          <span aria-hidden className="text-muted">›</span>
        </Card>
      </Link>

      <h2 className={section}>APARIENCIA</h2>
      <ThemePicker />

      <h2 className={section}>APP</h2>
      <InstallCard onStateKnown={setInstalled} />

      {installed ? (
        <>
          <h2 className={section}>SEGURIDAD</h2>
          {!lockAvailable ? (
            <Card><p className="text-sm text-muted">Para el bloqueo activa Face ID, huella o un código de pantalla en este dispositivo.</p></Card>
          ) : (
          <Card>
            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="block font-semibold">Bloqueo con Face ID o huella</span>
                <span className="block text-sm text-muted">Se pide al abrir y al volver tras un minuto fuera. Solo en este dispositivo.</span>
              </span>
              <Switch label="Bloqueo con Face ID o huella" on={lockOn} onClick={toggleLock} />
            </div>
            {lockNote ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{lockNote}</p> : null}
          </Card>
          )}
        </>
      ) : null}

      <h2 className={section}>GENERAL</h2>
      <Card className="!p-0">
        {GENERAL.map((item) => (
          <Link key={item.href} href={item.href}
            className="flex min-h-14 items-center justify-between border-b border-line px-4 font-semibold last:border-b-0">
            {item.label}
            <span aria-hidden className="text-muted">›</span>
          </Link>
        ))}
      </Card>

      <button onClick={() => supabase.auth.signOut()}
        className="mt-8 w-full rounded-full border border-line bg-card py-3.5 font-bold text-red-600 dark:text-red-400">
        Cerrar sesión
      </button>
    </div>
  );
}
