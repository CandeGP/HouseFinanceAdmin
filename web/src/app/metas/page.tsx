"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Bar, Card, fieldClass, PageTitle, primaryButton } from "@/components/ui";
import { DatePickerField } from "@/components/DatePickerField";
import { setAside, validateGoal, type Goal } from "@/lib/goals";
import { dayLabel, mxn, todayIso } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { parseAmount } from "@/lib/transactions";

const COLUMNS = "id,owner_id,name,target_amount,saved_amount,due_on";
const FAILED = "No se pudo guardar. Revisa tu conexión e intenta otra vez.";

/** Metas de ahorro: cuánto falta y cuánto apartar por quincena. */
export default function Metas() {
  const { finance, uid, reload } = useFinance();
  const today = todayIso();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [due, setDue] = useState("");
  const [adding, setAdding] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data, error: failed } = await supabase.from("savings_goals").select(COLUMNS).order("due_on");
    if (failed) return setError("No se pudieron cargar las metas.");
    setGoals(data as Goal[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  /** Toda escritura confirma que tocó una fila: RLS puede rechazar en silencio. */
  async function write(request: PromiseLike<{ data: unknown[] | null; error: unknown }>) {
    setError(null);
    const { data, error: failed } = await request;
    if (failed || !data?.length) {
      setError(FAILED);
      return false;
    }
    await load();
    reload(); // el Resumen descuenta lo que apartas
    return true;
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const check = validateGoal(name, target, due, today, parseAmount);
    if (!check.ok) return setError(check.error);
    const household_id = finance.members.find((m) => m.user_id === uid)!.household_id;
    if (await write(supabase.from("savings_goals").insert({ ...check.value, household_id, owner_id: uid }).select("id"))) {
      setName(""); setTarget(""); setDue("");
    }
  }

  async function deposit(goal: Goal) {
    const amount = parseAmount(adding[goal.id] ?? "");
    if (amount === null || amount <= 0) return setError("Escribe cuánto vas a abonar.");
    if (await write(supabase.from("savings_goals").update({ saved_amount: Number(goal.saved_amount) + amount }).eq("id", goal.id).select("id"))) {
      setAdding((a) => ({ ...a, [goal.id]: "" }));
    }
  }

  const remove = (goal: Goal) => {
    if (window.confirm(`¿Borrar la meta ${goal.name}?`)) write(supabase.from("savings_goals").delete().eq("id", goal.id).select("id"));
  };

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Metas de ahorro" back={{ href: "/cuenta", label: "Cuenta" }} />
      {error ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}

      <form onSubmit={create} noValidate className="flex flex-col gap-2">
        <input className={fieldClass} aria-label="Nombre de la meta" placeholder="Meta (ej. Vacaciones)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={fieldClass} inputMode="decimal" aria-label="Cuánto quieres juntar" placeholder="Cuánto quieres juntar" value={target} onChange={(e) => setTarget(e.target.value)} />
        <DatePickerField label="Para cuándo" empty="Elegir fecha" value={due} min={today} onChange={setDue} />
        <button className={primaryButton}>Crear meta</button>
      </form>

      {goals === null && !error ? <p className="mt-4 text-muted">Cargando…</p> : null}
      {goals?.length === 0 ? <p className="mt-4 text-muted">Aún no tienes metas. Crea una y te decimos cuánto apartar cada quincena.</p> : null}

      <div className="mt-4 flex flex-col gap-3">
        {(goals ?? []).map((goal) => {
          const plan = setAside(goal, today);
          const mine = goal.owner_id === uid;
          return (
            <Card key={goal.id} className="!p-4">
              <div className="flex justify-between gap-3 font-semibold">
                <span className="truncate">{goal.name}</span>
                <span>{mxn(goal.saved_amount)} de {mxn(goal.target_amount)}</span>
              </div>
              <div className="my-2"><Bar pct={(goal.saved_amount / goal.target_amount) * 100} /></div>
              <p className={`text-sm ${plan.overdue ? "text-red-600 dark:text-red-400" : "text-muted"}`}>
                {plan.done ? "¡Meta cumplida!" : plan.overdue
                  ? `Venció el ${dayLabel(goal.due_on)}: faltan ${mxn(plan.remaining)}`
                  : `Para el ${dayLabel(goal.due_on)}: aparta ${mxn(plan.perQuincena)} por quincena (faltan ${mxn(plan.remaining)})`}
              </p>
              {mine ? (
                <div className="mt-3 flex gap-2">
                  {plan.done ? null : (
                    <>
                      <input className={`${fieldClass} min-w-0 flex-1`} inputMode="decimal" aria-label={`Abonar a ${goal.name}`} placeholder="Abonar"
                        value={adding[goal.id] ?? ""} onChange={(e) => setAdding((a) => ({ ...a, [goal.id]: e.target.value }))} />
                      <button type="button" className="rounded-full border border-line bg-card px-4 font-semibold" onClick={() => deposit(goal)}>Abonar</button>
                    </>
                  )}
                  <button type="button" className="px-2 text-sm font-semibold text-red-600 dark:text-red-400" onClick={() => remove(goal)}>Borrar</button>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
