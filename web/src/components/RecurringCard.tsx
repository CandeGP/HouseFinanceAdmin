"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { dayLabel, mxn } from "@/lib/format";
import { merchantName, type RecurringCharge } from "@/lib/recurring";
import { supabase } from "@/lib/supabase";

export interface Rule { id: string; merchant: string; amount: number; day_of_month: number }

const SHOWN = 4;

/** Próximos cargos detectados; con un toque se confirman y cada mes se crea el gasto en «Por revisar». */
export function RecurringCard({ charges, rules, household, uid, onChange }: {
  charges: RecurringCharge[];
  rules: Rule[];
  household: string;
  uid: string;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const ruled = new Set(rules.map((r) => merchantName(r.merchant)));
  const suggestions = charges.filter((c) => !ruled.has(merchantName(c.merchant)));
  if (suggestions.length === 0 && rules.length === 0) return null;

  async function confirm(c: RecurringCharge) {
    setError(null);
    const { data, error: failed } = await supabase.from("recurring_rules").insert({
      household_id: household, owner_id: uid, merchant: c.merchant, amount: c.amount, card_id: c.cardId, category_id: c.categoryId,
      day_of_month: Number(c.lastDate.slice(8, 10)), last_generated_on: c.lastDate,
    }).select("id");
    if (failed || !data?.length) return setError("No se pudo guardar. Intenta otra vez.");
    onChange();
  }

  async function remove(rule: Rule) {
    if (!window.confirm(`¿Dejar de registrar ${rule.merchant} cada mes? Los gastos ya creados se quedan.`)) return;
    setError(null);
    const { data, error: failed } = await supabase.from("recurring_rules").delete().eq("id", rule.id).select("id");
    if (failed || !data?.length) return setError("No se pudo quitar. Intenta otra vez.");
    onChange();
  }

  return (
    <Card className="mt-4 !p-5">
      <p className="font-bold">Cargos que se repiten</p>
      <p className="text-sm text-muted">
        {suggestions.length > 0 ? `${mxn(suggestions.reduce((sum, c) => sum + c.amount, 0))} comprometidos (estimado). ` : ""}
        Confirma uno y cada mes aparece en Por revisar para aprobarlo con un toque.
      </p>
      {rules.map((r) => (
        <div key={r.id} className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate"><strong>{r.merchant}</strong> · {mxn(r.amount)} · día {r.day_of_month} ✓</span>
          <button className="shrink-0 py-1.5 font-semibold text-red-600 dark:text-red-400" onClick={() => remove(r)}>Quitar</button>
        </div>
      ))}
      {suggestions.slice(0, SHOWN).map((c) => (
        <div key={c.merchant} className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate"><strong>{c.merchant}</strong> · ~{dayLabel(c.nextExpected)} · {mxn(c.amount)}</span>
          <button className="shrink-0 py-1.5 font-semibold text-accent" onClick={() => confirm(c)}>Registrar cada mes</button>
        </div>
      ))}
      {suggestions.length > SHOWN ? <p className="mt-2 text-sm text-muted">y {suggestions.length - SHOWN} más</p> : null}
      {error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </Card>
  );
}
