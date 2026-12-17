"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { Card, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { ThemePicker } from "@/components/ThemePicker";
import { clearLock, enableLock, lockEnabled, lockSupported } from "@/lib/lock";

const section = "mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted";

const GENERAL = [
  { href: "/prestamos", label: "Préstamos y amigos" },
  { href: "/revisar", label: "Por revisar y duplicados" },
  { href: "/cuenta/tutoriales", label: "Tutoriales" },
  { href: "/cuenta/presupuestos", label: "Presupuestos por categoría" },
  { href: "/cuenta/reportes", label: "Reportes: mes contra mes" },
];

export default function Cuenta() {
  const { finance, uid } = useFinance();
  const [showInstall, setShowInstall] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lockOn, setLockOn] = useState(false);
  const [lockAvailable, setLockAvailable] = useState(false);
  const [lockNote, setLockNote] = useState<string | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    setLockOn(lockEnabled());
    lockSupported().then(setLockAvailable);
    setShowInstall(!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent));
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

      <h2 className={section}>APARIENCIA</h2>
      <ThemePicker />

      {lockAvailable ? (
        <>
          <h2 className={section}>SEGURIDAD</h2>
          <Card>
            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="block font-semibold">Bloqueo con Face ID o huella</span>
                <span className="block text-sm text-muted">Se pide al abrir y al volver tras un minuto fuera. Solo en este dispositivo.</span>
              </span>
              <button role="switch" aria-checked={lockOn} aria-label="Bloqueo con Face ID o huella" onClick={toggleLock}
                className={`relative h-8 w-14 shrink-0 rounded-full border border-line ${lockOn ? "bg-accent" : "bg-mist"}`}>
                <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${lockOn ? "left-7" : "left-0.5"}`} />
              </button>
            </div>
            {lockNote ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{lockNote}</p> : null}
          </Card>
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

      {showInstall ? (
        <Card className="mt-6">
          <p className="font-semibold">Instala la app en tu iPhone</p>
          <p className="mt-1 text-muted">
            Ábrela en Safari, toca <strong>Compartir</strong> y después <strong>Agregar a inicio</strong>.
          </p>
        </Card>
      ) : null}

      <button onClick={() => supabase.auth.signOut()}
        className="mt-8 w-full rounded-full border border-line bg-card py-3.5 font-bold text-red-600 dark:text-red-400">
        Cerrar sesión
      </button>
    </div>
  );
}
