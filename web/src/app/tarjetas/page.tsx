"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { Bar, Card, PageTitle, Tag, primaryButton } from "@/components/ui";
import { cardAccent, cardLabel } from "@/lib/cards";
import { dayLabel, mxn, payLabel, todayIso } from "@/lib/format";
import { balanceMessage, compareBalance, debtTotal, dueLine, nextPayment } from "@/lib/plan";
import { supabase } from "@/lib/supabase";

export default function Tarjetas() {
  const { finance, uid, scope, solo, reload } = useFinance();
  const today = todayIso();
  const cards = finance.cards.filter((c) => scope === "both" || c.owner_id === uid);
  const ownerLabel = (id: string) => finance.members.find((m) => m.user_id === id)?.display_name ?? "—";

  const [archived, setArchived] = useState<{ id: string; name: string; last4: string }[]>([]);

  useEffect(() => {
    supabase.from("cards").select("id,name,last4").eq("archived", true).eq("owner_id", uid)
      .then(({ data }) => setArchived(data ?? []));
  }, [uid, finance]);

  const [restoreError, setRestoreError] = useState<string | null>(null);

  async function restore(id: string) {
    setRestoreError(null);
    const { data, error } = await supabase.from("cards").update({ archived: false }).eq("id", id).select("id");
    if (error || !data?.length) return setRestoreError("No se pudo restaurar. Revisa tu conexión e intenta otra vez.");
    reload();
  }

  return (
    <>
      <PageTitle title="Tarjetas" subtitle="Ciclo actual, fecha de pago y uso del límite." />
      <Link href="/tarjeta" className={`${primaryButton} mb-4 block text-center md:inline-block md:px-8`}>Agregar tarjeta</Link>
      <Link href="/estado" className="mb-4 block rounded-full border border-line bg-card py-3 text-center font-semibold md:ml-3 md:inline-block md:px-8">
        Subir estado de cuenta
      </Link>

      <section className="grid gap-6 md:grid-cols-2">
        {cards.map((card) => {
          const est = finance.estimates[card.id];
          return (
            <Card key={card.id} style={{ borderTop: `6px solid ${cardAccent(card)}` }}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em]">
                    <Link href={`/detalle?card=${card.id}`}>{card.name} <span aria-hidden className="text-muted">›</span></Link>
                  </h2>
                  <p className="text-muted">{cardLabel(card)}</p>
                </div>
                <div className="flex gap-2">
                  {card.has_cashback ? <Tag>Cashback</Tag> : null}
                  {solo ? null : <Tag>{ownerLabel(card.owner_id)}</Tag>}
                </div>
              </div>

              {finance.payStatus[card.id] ? (
                <p
                  className={
                    finance.payStatus[card.id].status === "overdue"
                      ? "mt-4 text-sm font-semibold text-red-600 dark:text-red-400"
                      : "mt-4 text-sm font-semibold"
                  }
                >
                  {payLabel(finance.payStatus[card.id])}
                </p>
              ) : null}

              {(() => {
                const next = nextPayment(est, finance.payStatus[card.id], today);
                return next ? (
                  <p className="mt-2 text-sm">
                    <span className="font-bold">{mxn(next.amount)}</span> · {dueLine(next, dayLabel)}
                  </p>
                ) : null;
              })()}

              {card.monthly_budget !== null ? (
                <div className="mt-6">
                  {(() => {
                    const spent = finance.monthSpend[card.id]?.spent ?? 0;
                    const over = spent > card.monthly_budget;
                    return (
                      <>
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="font-semibold">Presupuesto del mes</span>
                          <span className={over ? "font-semibold text-red-600 dark:text-red-400" : "text-muted"}>
                            {mxn(spent)} de {mxn(card.monthly_budget)}
                          </span>
                        </div>
                        <Bar pct={(spent / card.monthly_budget) * 100} />
                        {over ? (
                          <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                            Te pasaste por {mxn(spent - card.monthly_budget)}
                          </p>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              ) : null}

              {est ? (
                <>
                  <div className="mt-6">
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-semibold">Uso del límite</span>
                      <span className="text-muted">{Math.round(est.usage_pct)}% de {mxn(est.credit_limit)}</span>
                    </div>
                    <Bar pct={est.usage_pct} />
                  </div>
                  <dl className="mt-6 grid grid-cols-2 gap-y-3 text-sm">
                    <dt className="text-muted">Ciclo</dt>
                    <dd className="text-right font-semibold">{dayLabel(est.cycle_start)} – {dayLabel(est.cycle_end)}</dd>
                    <dt className="text-muted">Fecha de pago</dt>
                    <dd className="text-right font-semibold">{dayLabel(est.due_date)}</dd>
                    <dt className="text-muted">Contado</dt>
                    <dd className="text-right font-semibold">{mxn(est.cycle_contado_total)}</dd>
                    <dt className="text-muted">Mensualidades MSI</dt>
                    <dd className="text-right font-semibold">{mxn(est.cycle_msi_total)}</dd>
                    <dt className="text-muted">Total del ciclo</dt>
                    <dd className="text-right text-lg font-semibold tracking-[-0.03em]">{mxn(est.cycle_total)}</dd>
                    <dt className="text-muted">MSI restante</dt>
                    <dd className="text-right font-semibold">{mxn(est.msi_remaining)}</dd>
                    <dt className="font-semibold">Debes en total</dt>
                    <dd className="text-right text-lg font-bold tracking-[-0.03em]">
                      {mxn(debtTotal(est, finance.payStatus[card.id]))}
                    </dd>
                  </dl>
                  {(() => {
                    const check = finance.balanceChecks[card.id];
                    if (!check) return null;
                    const cmp = compareBalance(debtTotal(est, finance.payStatus[card.id]), check.bank_balance);
                    return (
                      <div className="mt-4 rounded-xl bg-canvas p-4 text-sm">
                        <p className="text-muted">
                          Banco {mxn(check.bank_balance)} ({dayLabel(check.checked_on)}) · la app suma {mxn(cmp.app)}
                        </p>
                        <p className={cmp.verdict === "match" ? "mt-1 font-semibold" : "mt-1 font-semibold text-red-600 dark:text-red-400"}>
                          {balanceMessage(cmp, mxn)}
                        </p>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <p className="mt-6 text-muted">
                  {card.kind === "debit" ? "Tarjeta de débito: no tiene corte, pago ni límite." : "Sin ciclo calculado todavía."}
                </p>
              )}
              {card.owner_id === uid ? (
                <div className="mt-5 flex gap-2">
                  {finance.payStatus[card.id] ? (
                    <Link href={`/pagar?card=${card.id}`} className={`${primaryButton} flex-1 text-center`}>Pagar</Link>
                  ) : null}
                  <Link href={`/tarjeta?id=${card.id}`} className="flex-1 rounded-full border border-line bg-card py-3 text-center font-semibold">
                    Editar
                  </Link>
                </div>
              ) : null}
              {card.frozen ? <p className="mt-2 text-sm text-muted">Congelada: no se ofrece al registrar gastos.</p> : null}
            </Card>
          );
        })}
        {cards.length === 0 ? <Card><p className="text-muted">No hay tarjetas registradas.</p></Card> : null}
      </section>

      {archived.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold tracking-[0.08em] text-muted">ARCHIVADAS</h2>
          {restoreError ? <p className="mb-2 text-sm text-red-600 dark:text-red-400">{restoreError}</p> : null}
          {archived.map((c) => (
            <Card key={c.id} className="mb-2 flex items-center justify-between !p-3.5">
              <span>{c.name} ••{c.last4}</span>
              <button onClick={() => restore(c.id)} className="py-2 font-semibold text-accent">Restaurar</button>
            </Card>
          ))}
        </section>
      ) : null}
    </>
  );
}
