"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Card, PageTitle, fieldClass, primaryButton } from "@/components/ui";
import { mxn, todayIso } from "@/lib/format";
import { budgetLevel, sortBudgetRows } from "@/lib/reports";
import { supabase } from "@/lib/supabase";
import { categoryEmoji, parseAmount } from "@/lib/transactions";

/** Fila de la función SQL category_month_spend: lo gastado es solo de quien consulta. */
interface Spend { category_id: string; spent: number; household_spent: number; budget: number | null }

const BAR = { over: "bg-red-500", near: "bg-amber-400", ok: "bg-emerald-400", none: "" };

export default function Presupuestos() {
  const { finance, solo } = useFinance();
  const [spends, setSpends] = useState<Spend[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: failed } = await supabase.rpc("category_month_spend", { p_ref: todayIso() });
    if (failed) setError("No se pudieron cargar los presupuestos.");
    setSpends((data ?? []) as Spend[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const byId = new Map((spends ?? []).map((s) => [s.category_id, s]));
  const rows = sortBudgetRows(
    finance.categories.map((c) => ({
      ...c,
      spent: byId.get(c.id)?.spent ?? 0,
      household: byId.get(c.id)?.household_spent ?? 0,
      budget: byId.get(c.id)?.budget ?? null,
    })),
  );

  async function save(event: FormEvent, categoryId: string) {
    event.preventDefault();
    const clean = text.trim();
    const amount = clean === "" ? null : parseAmount(clean);
    if (clean !== "" && amount === null) return setError("Presupuesto inválido (déjalo vacío para quitarlo)");
    setError(null);
    const { error: failed } = await supabase.rpc("set_category_budget", { p_category: categoryId, p_amount: amount });
    if (failed) return setError("No se pudo guardar el presupuesto.");
    setEditing(null);
    load();
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Presupuestos" back={{ href: "/cuenta", label: "Cuenta" }}
        subtitle={solo
          ? "Tu presupuesto se compara con tu gasto de este mes. Toca una categoría para fijarlo."
          : "Las categorías son de los dos, pero el presupuesto es solo tuyo. Toca una categoría para fijarlo."} />
      {error && !editing ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {spends === null ? <p className="text-muted">Cargando…</p> : null}
      <div className="flex flex-col gap-2">
        {spends === null ? null : rows.map((row) => {
          const level = budgetLevel(row.spent, row.budget);
          const open = editing === row.id;
          return (
            <Card key={row.id} className="!p-4">
              <button type="button" aria-expanded={open} className="w-full text-left"
                onClick={() => { setEditing(open ? null : row.id); setText(row.budget?.toString() ?? ""); setError(null); }}>
                <span className="font-semibold">{categoryEmoji(row.icon)} {row.name}</span>
                <span className="block text-sm text-muted">
                  Este mes: {mxn(row.spent)}
                  {row.budget === null ? " · sin presupuesto" : ` de ${mxn(row.budget)} (${Math.round((row.spent / row.budget) * 100)}%)`}
                  {level === "over" ? ` · te pasaste por ${mxn(row.spent - row.budget!)}` : ""}
                </span>
                {row.budget === null ? null : (
                  <span className="mt-2 block h-2 overflow-hidden rounded-full bg-mist">
                    <span className={`block h-full rounded-full ${BAR[level]}`} style={{ width: `${Math.min(100, (row.spent / row.budget) * 100)}%` }} />
                  </span>
                )}
                {row.household > row.spent + 0.005 ? <span className="block text-sm text-muted">Entre los dos: {mxn(row.household)}</span> : null}
              </button>
              {open ? (
                <form onSubmit={(e) => save(e, row.id)} className="mt-3">
                  <input className={fieldClass} inputMode="decimal" autoFocus aria-label={`Presupuesto mensual de ${row.name}`}
                    placeholder="Presupuesto mensual (vacío = quitar)" value={text}
                    onChange={(e) => { setText(e.target.value); setError(null); }} />
                  {error ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
                  <button type="submit" className={`${primaryButton} mt-2 w-full`}>Guardar</button>
                </form>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
