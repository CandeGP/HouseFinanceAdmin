"use client";

import { useEffect, useState } from "react";
import { Card, PageTitle, Switch } from "@/components/ui";
import { supabase } from "@/lib/supabase";

const section = "mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted";

export default function Configuracion() {
  const [showAllowance, setShowAllowance] = useState(false);
  const [info, setInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setShowAllowance(data.user?.user_metadata?.show_allowance === true));
  }, []);

  async function toggleAllowance() {
    setError(null);
    const next = !showAllowance;
    setShowAllowance(next);
    const { error: failed } = await supabase.auth.updateUser({ data: { show_allowance: next } });
    if (failed) {
      setShowAllowance(!next);
      setError("No se pudo guardar. Revisa tu conexión.");
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Configuración" back={{ href: "/cuenta", label: "Cuenta" }} />

      <h2 className={section}>CONFIGURACIÓN DE RESUMEN</h2>
      <Card className="!p-4">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1 font-semibold">Puedes gastar hoy</span>
          <Switch label="Puedes gastar hoy" on={showAllowance} onClick={toggleAllowance} />
          <button type="button" onClick={() => setInfo(!info)} aria-expanded={info} aria-label="Qué es «Puedes gastar hoy»"
            className="grid size-11 shrink-0 place-items-center">
            <span aria-hidden className="grid size-6 place-items-center rounded-full border border-muted font-serif text-sm font-bold italic text-muted">i</span>
          </button>
        </div>
        {info ? <p className="mt-2 text-sm text-muted">Te dice cuánto puedes gastar al día conforme a tu salario.</p> : null}
        {error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </Card>
    </div>
  );
}
