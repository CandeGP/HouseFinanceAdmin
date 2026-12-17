"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Centered } from "@/components/Auth";
import { Card, primaryButton } from "@/components/ui";
import { clearLock, lockEnabled, shouldLock, unlock } from "@/lib/lock";
import { supabase } from "@/lib/supabase";

/** Cubre la app con una pantalla de desbloqueo; lo de abajo se queda montado para no perder lo que se estaba escribiendo. */
export function LockGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(lockEnabled);
  const [failed, setFailed] = useState(false);
  const leftAt = useRef<number | null>(null);

  const open = useCallback(async (silent = false) => {
    setFailed(false);
    if (await unlock()) setLocked(false);
    else setFailed(!silent);
  }, []);

  useEffect(() => {
    const onChange = () => {
      if (document.hidden) {
        leftAt.current = Date.now();
      } else if (shouldLock(lockEnabled(), leftAt.current, Date.now())) {
        setLocked(true);
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  // En iPhone pedir Face ID sin un toque puede rechazarse: se intenta una vez y queda el botón.
  useEffect(() => {
    if (locked) open(true);
  }, [locked, open]);

  return (
    <>
      <div hidden={locked}>{children}</div>
      {locked ? (
        <Centered>
          <Card className="text-center">
            <h1 className="text-2xl font-semibold tracking-[-0.03em]">Finanzas en pareja</h1>
            <p className="mt-2 text-muted">Desbloquea con Face ID o tu huella para ver tus datos.</p>
            {failed ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">No se pudo verificar. Intenta de nuevo.</p> : null}
            <button className={`${primaryButton} mt-5 w-full`} onClick={() => open()}>Desbloquear</button>
            {/* Salida si la passkey se borró del dispositivo: sin esto la persona quedaría fuera. */}
            <button className="mt-3 py-2 font-semibold text-muted" onClick={() => { clearLock(); supabase.auth.signOut(); }}>
              Cerrar sesión
            </button>
          </Card>
        </Centered>
      ) : null}
    </>
  );
}
