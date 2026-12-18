"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { BackLabel, Card, EditLabel, fieldClass, primaryButton } from "@/components/ui";
import { paidInstant, splitPayment, type Destination } from "@/lib/card";
import { dayLabel, mxn, todayIso } from "@/lib/format";
import type { PaymentMethod } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import { parseAmount } from "@/lib/transactions";

interface CardPayment {
  id: string;
  owner_id: string;
  amount: number;
  paid_at: string;
  method: PaymentMethod;
  notes: string | null;
  destination: Destination;
}

const chip = (on: boolean) => `rounded-2xl border bg-card px-3 py-2.5 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line"}`;
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function PagarPage() {
  return (
    <Suspense>
      <ByCard />
    </Suspense>
  );
}

function ByCard() {
  const cardId = useSearchParams().get("card");
  return <Pagar key={cardId} cardId={cardId} />;
}

function Pagar({ cardId }: { cardId: string | null }) {
  const router = useRouter();
  const { finance, uid, reload } = useFinance();
  const card = finance.cards.find((c) => c.id === cardId && c.owner_id === uid);
  const status = card ? finance.payStatus[card.id] : undefined;
  const openCutoff = card ? finance.estimates[card.id]?.cycle_end : undefined;
  const remaining = Math.max(status?.remaining ?? 0, 0);
  const proposed = remaining > 0 ? remaining.toFixed(2) : "";

  const blank = () => ({
    amountText: proposed, method: "transfer" as PaymentMethod,
    notes: "", date: todayIso(), excessTo: "next_cycle" as Destination,
  });
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<CardPayment | null>(null);
  const [payments, setPayments] = useState<CardPayment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<ReturnType<typeof blank>>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  };

  const cutoff = status?.cutoff_date;
  const load = useCallback(async () => {
    if (!cardId || !cutoff) return;
    const { data } = await supabase
      .from("card_payments")
      .select("id,owner_id,amount,paid_at,method,notes,destination")
      .eq("card_id", cardId)
      .eq("cutoff_date", cutoff)
      .order("paid_at", { ascending: false });
    setPayments((data ?? []) as CardPayment[]);
  }, [cardId, cutoff]);
  useEffect(() => { load(); }, [load]);

  // Cuando cambia lo que falta (tras guardar o borrar), el monto propuesto se pone al día.
  useEffect(() => {
    if (!editing) setDraft((d) => ({ ...d, amountText: proposed }));
  }, [proposed, editing]);

  const back = () => (window.history.length > 1 ? router.back() : router.push("/tarjetas"));
  if (!card || !status) {
    return (
      <div className="mx-auto max-w-md">
        <button onClick={back} className="inline-flex min-h-11 items-center font-semibold text-accent"><BackLabel /></button>
        <p className="text-muted">Esta tarjeta no tiene un corte por pagar.</p>
      </div>
    );
  }

  const typed = parseAmount(draft.amountText);
  const excess = !editing && typed !== null ? typed - remaining : 0;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (typed === null) return setError("Monto inválido");
    if (!draft.date || draft.date > todayIso()) return setError("La fecha no puede ser futura");
    const household_id = finance.members.find((m) => m.user_id === uid)!.household_id;
    const common = { method: draft.method, notes: draft.notes.trim() || null };
    setBusy(true);
    let failed: boolean;
    if (editing) {
      const paid_at = paidInstant(draft.date, todayIso(), new Date(), editing.paid_at);
      const { data, error: e } = await supabase.from("card_payments").update({ ...common, amount: typed, paid_at })
        .eq("id", editing.id).select("id");
      failed = Boolean(e) || !data?.length;
    } else {
      const parts = splitPayment(typed, remaining, draft.excessTo);
      if (!openCutoff && parts.some((p) => p.destination === "next_cycle")) {
        setBusy(false);
        return setError("No se pudo calcular el siguiente corte");
      }
      const paid_at = paidInstant(draft.date, todayIso(), new Date());
      // Un solo insert: o entran las dos partes o ninguna.
      const { data, error: e } = await supabase.from("card_payments").insert(
        parts.map((part) => ({
          ...common, household_id, owner_id: uid, card_id: card!.id, paid_at,
          amount: part.amount, destination: part.destination,
          cutoff_date: part.destination === "cycle" ? status!.cutoff_date : part.destination === "next_cycle" ? openCutoff! : null,
        })),
      ).select("id");
      failed = Boolean(e) || !data?.length;
    }
    setBusy(false);
    if (failed) return setError("No se pudo guardar el pago. Intenta otra vez.");
    setEditing(null);
    setDraft(blank());
    load();
    reload();
  }

  async function remove(payment: CardPayment) {
    if (!window.confirm(`¿Borrar el pago de ${mxn(payment.amount)}?`)) return;
    const { data, error: e } = await supabase.from("card_payments").delete().eq("id", payment.id).select("id");
    if (e || !data?.length) return setError("No se pudo borrar el pago.");
    if (editing?.id === payment.id) setEditing(null);
    load();
    reload();
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4 flex items-center justify-between gap-2">
        <button onClick={back} className="inline-flex min-h-11 items-center font-semibold text-accent"><BackLabel /></button>
        <h1 className="truncate text-lg font-bold">Pago a {card.name}</h1>
        <span className="w-12" />
      </div>

      <Card className="!p-4">
        <p className="text-sm text-muted">Corte del {dayLabel(status.cutoff_date)} · límite de pago {dayLabel(status.due_date)}</p>
        <p className="font-semibold">
          A pagar: {mxn(status.target_amount)} {status.target_source === "statement" ? "(según tu estado de cuenta)" : "(estimado de la app)"}
        </p>
        <p className="text-sm">Falta: {mxn(remaining)}</p>
      </Card>

      <form onSubmit={save} noValidate>
        <fieldset disabled={busy} className="mt-3 flex min-w-0 flex-col gap-2">
          <p className="font-bold">{editing ? "Editar pago" : "Registrar pago"}</p>
          <input className={`${fieldClass} min-w-0 appearance-none`} type="date" aria-label="Fecha del pago" max={todayIso()}
            value={draft.date} onChange={(e) => set({ date: e.target.value })} />
          <input className={fieldClass} inputMode="decimal" aria-label="Monto pagado" placeholder="Monto pagado (MXN)"
            value={draft.amountText} onChange={(e) => set({ amountText: e.target.value })} />
          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          {excess > 0.005 ? (
            <>
              <p className="text-sm font-semibold">
                {remaining > 0 ? `Sobran ${mxn(excess)} del corte. ¿A dónde van?` : `El corte ya está pagado: ${mxn(excess)} de más. ¿A dónde van?`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={draft.excessTo === "next_cycle"} onClick={() => set({ excessTo: "next_cycle" })}
                  className={chip(draft.excessTo === "next_cycle")}>Siguiente corte</button>
                <button type="button" aria-pressed={draft.excessTo === "capital"} onClick={() => set({ excessTo: "capital" })}
                  className={chip(draft.excessTo === "capital")}>Abono a capital</button>
              </div>
              <p className="text-sm text-muted">
                {draft.excessTo === "capital" ? "Baja lo que falta de tus compras a meses." : "Baja lo que pagarás en el siguiente corte de la tarjeta."}
              </p>
            </>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            {(["transfer", "cash"] as const).map((method) => (
              <button type="button" key={method} aria-pressed={draft.method === method} onClick={() => set({ method })}
                className={chip(draft.method === method)}>{method === "cash" ? "Efectivo" : "Transferencia"}</button>
            ))}
          </div>
          <input className={fieldClass} aria-label="Nota" placeholder="Nota (opcional)" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
          <button type="submit" className={`${primaryButton} mt-2`}>{busy ? "Guardando…" : "Guardar pago"}</button>
          {editing ? (
            <button type="button" className="py-2 font-semibold text-accent" onClick={() => { setEditing(null); setDraft(blank()); }}>
              Dejar de editar
            </button>
          ) : null}
        </fieldset>
      </form>

      <h2 className="mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted">PAGOS DE ESTE CORTE</h2>
      {payments.length === 0 ? <p className="text-muted">Aún no hay pagos registrados de este corte.</p> : null}
      <div className="flex flex-col gap-2">
        {payments.map((p) => (
          <Card key={p.id} className="flex items-center justify-between gap-3 !p-3.5">
            <span>
              <span className="block font-semibold">{mxn(p.amount)}</span>
              <span className="block text-xs text-muted">
                {dayLabel(localDay(p.paid_at))} · {p.destination === "next_cycle" ? "Adelanto al siguiente corte" : p.method === "cash" ? "Efectivo" : "Transferencia"}
              </span>
            </span>
            {p.owner_id === uid ? (
              <span className="flex gap-3 text-sm font-semibold">
                <button className="inline-flex min-h-11 items-center text-accent" onClick={() => {
                  setEditing(p);
                  setError(null);
                  setDraft({ amountText: Number(p.amount).toFixed(2), method: p.method, notes: p.notes ?? "", date: localDay(p.paid_at), excessTo: "next_cycle" });
                }}><EditLabel /></button>
                <button className="py-2 text-red-600 dark:text-red-400" onClick={() => remove(p)}>Borrar</button>
              </span>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}
