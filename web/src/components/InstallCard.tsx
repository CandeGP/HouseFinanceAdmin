"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { canPromptInstall, currentPlatform, isInstalled, onInstallChange, promptInstall, type Platform } from "@/lib/install";
import { lockEnabled } from "@/lib/lock";

const SYSTEM: Record<Platform, string> = { ios: "iPhone o iPad", android: "Android", desktop: "Computadora" };

const HOW: Record<Platform, string> = {
  ios: "Ábrela en Safari, toca Compartir y después Agregar a inicio.",
  android: "En Chrome abre el menú ⋮ y toca Instalar app (o Agregar a la pantalla principal).",
  desktop: "En Chrome o Edge toca el ícono de instalar en la barra de direcciones.",
};

/** Estado de la app (instalada o en navegador), cómo instalarla y un diagnóstico para copiar y mandar. */
export function InstallCard({ onStateKnown }: { onStateKnown?: (installed: boolean) => void }) {
  const [state, setState] = useState<{ installed: boolean; platform: Platform; canPrompt: boolean } | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const next = { installed: isInstalled(), platform: currentPlatform(), canPrompt: canPromptInstall() };
      setState(next);
      onStateKnown?.(next.installed);
    };
    read();
    return onInstallChange(read);
  }, [onStateKnown]);

  if (!state) return null;
  const { installed, platform, canPrompt } = state;

  async function install() {
    setNote((await promptInstall()) ? "Instalando… ábrela desde tu pantalla de inicio." : "No se instaló. Puedes intentarlo otra vez.");
  }

  async function copyDiagnostic() {
    const text = [
      `Versión web: ${process.env.NEXT_PUBLIC_BUILD ?? "local"}`,
      `Modo: ${installed ? "app instalada" : "navegador"}`,
      `Sistema: ${SYSTEM[platform]}`,
      `Bloqueo: ${lockEnabled() ? "activado" : "apagado"}`,
      `Pantalla: ${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
      `Navegador: ${navigator.userAgent}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setNote("Diagnóstico copiado. Pégalo en un mensaje.");
    } catch {
      setNote("No se pudo copiar. Toma una captura de esta pantalla.");
    }
  }

  return (
    <Card>
      <p className="font-semibold">{installed ? "App instalada ✓" : "Estás en el navegador"}</p>
      <p className="mt-1 text-sm text-muted">
        {installed
          ? `Abierta como app en ${SYSTEM[platform]}. Aquí puedes activar el bloqueo.`
          : `Instálala para abrirla como app y poder activar el bloqueo. ${HOW[platform]}`}
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {!installed && canPrompt ? <button className="rounded-full bg-accent px-5 py-2.5 font-semibold text-on-accent" onClick={install}>Instalar la app</button> : null}
        <button className="py-2 font-semibold text-accent" onClick={copyDiagnostic}>Copiar diagnóstico</button>
      </div>
      {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}
    </Card>
  );
}
