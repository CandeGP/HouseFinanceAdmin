"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { BackLabel, Bar, Card, EditLabel, fieldClass, primaryButton, Stat } from "@/components/ui";
import { CardVisual } from "@/components/WalletStack";
import { dayLabel, mxn, payLabel, todayIso } from "@/lib/format";
import { balanceMessage, compareBalance, debtTotal, dueLine, nextPayment, parseBankBalance } from "@/lib/plan";
import { supabase } from "@/lib/supabase";

const PAYMENTS_SHOWN = 50;
const TAB_LABELS = { mov: "Movimientos", pagos: "Pagos", ajustes: "Ajustes" } as const;
const PAY_METHODS: Record<string, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta", spei: "SPEI" };
type PaymentRow = { id: string; amount: number; paid_at: string; method: string };

export default function DetallePage() {
  return (
    <Suspense>
      <Detalle />
    </Suspense>
  );
}

function Detalle() {
  const router = useRouter();
  const id = useSearchParams().get("card");
  const { finance, uid, reload } = useFinance();
  const card = finance.cards.find((c) => c.id === id);
  const [bank, setBank] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"mov" | "pagos" | "ajustes">("mov");
  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const cardId = card?.id;
  useEffect(() => {
    if (!cardId || tab !== "pagos") return;
    supabase.from("card_payments").select("id,amount,paid_at,method").eq("card_id", cardId)
      .order("paid_at", { ascending: false }).limit(PAYMENTS_SHOWN)
      .then(({ data }) => setPayments((data ?? []) as PaymentRow[]));
  }, [cardId, tab]);
  if (!card) return <p className="text-muted">No se encontró la tarjeta.</p>;

  const mine = card.owner_id === uid;
  const debit = card.kind === "debit";
  const estimate = finance.estimates[card.id];
  const debt = debtTotal(estimate, finance.payStatus[card.id]);
  const check = finance.balanceChecks[card.id];
  const since = new Date();
  since.setMonth(since.getMonth() - 2);
  const movements = finance.txs.filter((t) => t.card_id === card.id && t.occurred_at.slice(0, 10) >= since.toISOString().slice(0, 10));

  async function reconcileBank(event: FormEvent) {
    event.preventDefault();
    const value = parseBankBalance(bank);
    if (value === null) return setError("Escribe el saldo que muestra el banco (puede ser 0)");
    setBusy(true);
    setError(null);
    const household_id = finance.members.find((m) => m.user_id === uid)!.household_id;
    const { data, error: failed } = await supabase.from("card_balance_checks")
      .insert({ household_id, owner_id: uid, card_id: card!.id, bank_balance: value, checked_on: todayIso() }).select("id");
    setBusy(false);
    if (failed || !data?.length) return setError("No se pudo guardar. Intenta otra vez.");
    setBank("");
    reload();
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4 flex items-center justify-between gap-2">
        <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/tarjetas"))} className="inline-flex min-h-11 items-center font-semibold text-accent"><BackLabel /></button>
        <h1 className="truncate text-lg font-bold">{card.name}</h1>
        {mine ? <Link href={`/tarjeta?id=${card.id}`} className="inline-flex min-h-11 items-center font-semibold text-accent"><EditLabel /></Link> : <span className="w-12" />}
      </div>

      <CardVisual card={card} />
      <Card className="mt-3 !p-4">
        {debit ? (
          <p>Tarjeta de débito: no tiene corte, pago ni límite.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Stat compact label="Debes en total" value={mxn(debt)} />
              <Stat compact label="Disponible" value={mxn(Math.max(card.credit_limit - debt, 0))} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
              <span className="rounded-full border border-line px-3 py-1.5">Corte día {card.cutoff_day}</span>
              <span className="rounded-full border border-line px-3 py-1.5">Pago día {card.due_day}</span>
              {card.has_cashback ? <span className="rounded-full border border-line px-3 py-1.5">Cashback</span> : null}
            </div>
          </>
        )}
        {card.alt_last4?.length ? <p className="mt-2 text-sm text-muted">También aparece como: {card.alt_last4.map((x) => `•••• ${x}`).join(", ")}</p> : null}
        {card.frozen ? <p className="mt-2 text-sm text-muted">Congelada: no se ofrece al registrar gastos.</p> : null}
      </Card>

      {mine && !debit ? (
        <>
          <div className="mt-3 flex gap-2">
            {finance.payStatus[card.id] ? <Link href={`/pagar?card=${card.id}`} className={`${primaryButton} flex-1 text-center`}>Pagar tarjeta</Link> : null}
            <Link href="/estado" className="flex-1 rounded-full border border-line bg-card py-3 text-center font-semibold">Subir estado</Link>
          </div>
        </>
      ) : null}

      <div role="tablist" aria-label="Secciones de la tarjeta" className="mt-4 grid grid-cols-3 rounded-full border border-line bg-card p-1">
        {(["mov", "pagos", "ajustes"] as const).map((key) => (
          <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`min-h-10 rounded-full text-sm font-semibold ${tab === key ? "bg-accent text-on-accent" : "text-muted"}`}>
            {TAB_LABELS[key]}
          </button>
        ))}
      </div>

      {tab === "mov" ? (
        <>
      {estimate ? (
        <Card className="mt-3 !p-4">
          {finance.payStatus[card.id] ? (
            <p className={`text-sm font-semibold ${finance.payStatus[card.id].status === "overdue" ? "text-red-600 dark:text-red-400" : ""}`}>
              {payLabel(finance.payStatus[card.id])}
            </p>
          ) : null}
          {(() => {
            const next = nextPayment(estimate, finance.payStatus[card.id], todayIso());
            return next ? <p className="mt-1 text-sm"><span className="font-bold">{mxn(next.amount)}</span> · {dueLine(next, dayLabel)}</p> : null;
          })()}
          <dl className="mt-4 grid grid-cols-2 gap-y-3 text-sm">
            <dt className="text-muted">Ciclo</dt>
            <dd className="text-right font-semibold">{dayLabel(estimate.cycle_start)} – {dayLabel(estimate.cycle_end)}</dd>
            <dt className="text-muted">Fecha de pago</dt>
            <dd className="text-right font-semibold">{dayLabel(estimate.due_date)}</dd>
            <dt className="text-muted">Contado</dt>
            <dd className="text-right font-semibold">{mxn(estimate.cycle_contado_total)}</dd>
            <dt className="text-muted">Mensualidades MSI</dt>
            <dd className="text-right font-semibold">{mxn(estimate.cycle_msi_total)}</dd>
            <dt className="text-muted">Total del ciclo</dt>
            <dd className="text-right text-lg font-semibold tracking-[-0.03em]">{mxn(estimate.cycle_total)}</dd>
            <dt className="text-muted">MSI restante</dt>
            <dd className="text-right font-semibold">{mxn(estimate.msi_remaining)}</dd>
          </dl>
        </Card>
      ) : null}

          <div className="mt-3">
      {movements.length === 0 ? <p className="text-muted">Sin movimientos en los últimos meses.</p> : null}
      <div className="flex flex-col gap-2">
        {movements.map((t) => (
          <Link key={t.id} href={`/gasto?id=${t.id}`}>
            <Card className="flex items-center justify-between gap-3 !p-3.5">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{t.merchant}</span>
                <span className="block text-xs text-muted">{dayLabel(t.occurred_at.slice(0, 10))}</span>
              </span>
              <span className="shrink-0 font-semibold">{mxn(t.amount)}</span>
            </Card>
          </Link>
        ))}
      </div>
          </div>
        </>
      ) : null}

      {tab === "pagos" ? (
        <div className="mt-3 flex flex-col gap-2">
          {payments === null ? <p className="text-muted">Cargando…</p> : null}
          {payments?.length === 0 ? <p className="text-muted">Aún no hay pagos registrados a esta tarjeta.</p> : null}
          {payments?.map((pay) => (
            <Card key={pay.id} className="flex items-center justify-between gap-3 !p-3.5">
              <span>
                <span className="block font-semibold">{dayLabel(pay.paid_at.slice(0, 10))}</span>
                <span className="block text-xs text-muted">{PAY_METHODS[pay.method] ?? pay.method}</span>
              </span>
              <span className="font-semibold">{mxn(pay.amount)}</span>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === "ajustes" ? (
        <>
      {card.monthly_budget !== null ? (
        <Card className="mt-3 !p-4">
          {(() => {
            const spent = finance.monthSpend[card.id]?.spent ?? 0;
            const over = spent > card.monthly_budget;
            return (
              <>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span className="font-semibold">Presupuesto del mes</span>
                  <span className={over ? "font-semibold text-red-600 dark:text-red-400" : "text-muted"}>{mxn(spent)} de {mxn(card.monthly_budget)}</span>
                </div>
                <Bar pct={(spent / card.monthly_budget) * 100} />
                {over ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">Te pasaste por {mxn(spent - card.monthly_budget)}</p> : null}
              </>
            );
          })()}
        </Card>
      ) : mine ? (
        <p className="mt-3 text-sm text-muted">Toca Editar para fijar un presupuesto mensual</p>
      ) : null}

      {mine && !debit ? (
        <>
          <Card className="mt-3 !p-4">
            {check ? (
              <p className="text-sm">
                Banco {mxn(check.bank_balance)} ({dayLabel(check.checked_on)}) · la app suma {mxn(debt)}.{" "}
                {balanceMessage(compareBalance(debt, check.bank_balance), mxn)}
              </p>
            ) : null}
            <form onSubmit={reconcileBank} noValidate className="mt-2 flex flex-col gap-2">
              <label className="text-sm font-semibold">
                {check ? "Volver a conciliar" : "Conciliar con el banco"}
                <input className={`${fieldClass} mt-1`} inputMode="decimal" placeholder="Saldo utilizado hoy" value={bank}
                  onChange={(e) => { setBank(e.target.value); setError(null); }} />
              </label>
              {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
              <button disabled={busy} className="rounded-full border border-line bg-card py-3 font-semibold">Comparar y guardar</button>
            </form>
          </Card>
        </>
      ) : null}

        </>
      ) : null}
    </div>
  );
}
