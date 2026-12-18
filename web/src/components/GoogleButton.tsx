"use client";

import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

const GIS_SRC = "https://accounts.google.com/gsi/client";

type Gis = {
  accounts: { id: {
    initialize(o: { client_id: string; nonce: string; callback(r: { credential: string }): void }): void;
    renderButton(el: HTMLElement, o: Record<string, string | number>): void;
  } };
};

function loadGis(): Promise<Gis> {
  const ready = (window as unknown as { google?: Gis }).google;
  if (ready) return Promise.resolve(ready);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve((window as unknown as { google: Gis }).google);
    s.onerror = () => reject(new Error("gis"));
    document.head.appendChild(s);
  });
}

async function sha256Hex(text: string) {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Botón oficial de Google: el consentimiento muestra el nombre de la app y no el dominio de Supabase. */
export function GoogleButton({ clientId, onError }: { clientId: string; onError: (message: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = crypto.randomUUID();
        const hashed = await sha256Hex(raw);
        const gis = await loadGis();
        if (cancelled || !box.current) return;
        gis.accounts.id.initialize({
          client_id: clientId,
          nonce: hashed,
          callback: async ({ credential }) => {
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: credential, nonce: raw });
            if (error) onError("No se pudo entrar con Google. Intenta otra vez.");
          },
        });
        gis.accounts.id.renderButton(box.current, {
          type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", locale: "es", width: 320,
        });
      } catch {
        onError("No se pudo cargar Google. Revisa tu conexión.");
      }
    })();
    return () => { cancelled = true; };
  }, [clientId, onError]);
  return <div ref={box} className="flex min-h-11 justify-center" />;
}
