"use client";

import { GastosTabs } from "@/components/Dock";
import { ScopeToggle, useFinance } from "@/components/Shell";
import { Card, CardChip, PageTitle, Tag } from "@/components/ui";
import { cardLabel } from "@/lib/cards";
import type { MsiInstallment } from "@/lib/data";
import { dayLabel, monthLabel, mxn } from "@/lib/format";
import { pendingInstallments, projectInstallments } from "@/lib/plan";

const MONTHS_IN_CHART = 5;
const TEAL_VIOLET = "linear-gradient(90deg,#3DD6D0,#8B7CFF)";
const compact = (n: number) => (Math.round(n) >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`);
const monthShort = (key: string) => new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));

/** Una compra a meses por transacción: la mensualidad que sigue (la de menor número). */
function activePurchases(rows: MsiInstallment[]): MsiInstallment[] {
  const next = new Map<string, MsiInstallment>();
  for (const row of rows) {
    const current = next.get(row.transaction_id);
    if (!current || row.installment_number < current.installment_number) next.set(row.transaction_id, row);
  }
  return [...next.values()].sort((a, b) => b.amount - a.amount);
}

/** Pista gris con relleno turquesa→violeta, como la barra de progreso de Android. */
function Track({ pct }: { pct: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15" role="presentation">
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: TEAL_VIOLET }} />
    </div>
  );
}

/** Calendario de compras a meses: lo que se paga de mensualidades en cada mes que viene. */
export default function Meses() {
  const { finance, uid, scope } = useFinance();
  const myCards = new Set(finance.cards.filter((c) => c.owner_id === uid).map((c) => c.id));
  const rows = finance.msi.filter((m) => scope === "both" || myCards.has(m.card_id));
  const months = projectInstallments(rows);
  const pending = pendingInstallments(months);
  const peak = Math.max(...months.map((m) => m.total), 1);
  const cardOf = (id: string) => finance.cards.find((c) => c.id === id);
  const purchases = activePurchases(rows);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Gastos" actions={<ScopeToggle compact className="md:hidden" />} />
      <GastosTabs />

      <Card className="!p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-base text-muted">Te falta pagar de compras a meses</p>
          {pending.lastMonth ? (
            <span className="shrink-0 rounded-full bg-accent/20 px-3 py-1.5 text-xs font-semibold text-accent">
              Hasta {monthLabel(pending.lastMonth)}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-4xl font-extrabold tracking-[-0.04em]">{mxn(pending.amount)}</p>
        <p className="text-base text-muted">{pending.installments} mensualidades</p>

        {months.length > 0 ? (
          <div className="mt-6 flex items-end gap-3" role="img" aria-label="Gráfica de mensualidades por mes">
            {months.slice(0, MONTHS_IN_CHART).map((m, i) => (
              <div key={m.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <span className="text-xs font-semibold">{compact(m.total)}</span>
                <div className="flex h-32 w-full items-end">
                  <span className={`w-full rounded-2xl ${i === 0 ? "" : "bg-white/20"}`}
                    style={{ height: `${Math.max(6, (m.total / peak) * 100)}%`, ...(i === 0 ? { background: "linear-gradient(180deg,#8B7CFF,#FF6FA8)" } : {}) }} />
                </div>
                <span className="text-xs capitalize text-muted">{monthShort(m.key)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      {purchases.length > 0 ? (
        <>
          <h2 className="mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted">COMPRAS ACTIVAS</h2>
          <div className="flex flex-col gap-3">
            {purchases.map((p) => {
              const card = cardOf(p.card_id);
              return (
                <Card key={p.transaction_id} className="!p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate font-semibold">{p.merchant}</p>
                    <p className="shrink-0 font-bold">{mxn(p.amount)}</p>
                  </div>
                  <p className="mb-3 mt-1 text-sm text-muted">
                    {card ? `${cardLabel(card)} · ` : ""}mensualidad {p.installment_number} de {p.installments}
                  </p>
                  <Track pct={(p.installment_number / p.installments) * 100} />
                </Card>
              );
            })}
          </div>
        </>
      ) : null}

      {months.length > 0 ? <h2 className="mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted">POR MES</h2> : null}
      <section className="flex flex-col gap-3">
        {months.map((month, index) => (
          <Card key={month.key} className="!p-0">
            <details open={index === 0} className="group">
              <summary className="cursor-pointer list-none px-5 py-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-lg font-semibold first-letter:uppercase tracking-[-0.03em]">{monthLabel(month.key)}</p>
                    <p className="text-sm text-muted">
                      {month.items.length} mensualidades
                      {month.finishing > 0 ? ` · ${month.finishing} termina${month.finishing > 1 ? "n" : ""}` : ""}
                    </p>
                  </div>
                  <p className="text-lg font-bold tracking-[-0.03em]">{mxn(month.total)}</p>
                </div>
                <div className="mt-3"><Track pct={(month.total / peak) * 100} /></div>
              </summary>
              <div className="divide-y divide-line border-t border-line">
                {month.items.map((item) => {
                  const card = cardOf(item.card_id);
                  return (
                    <div key={`${item.transaction_id}-${item.due_date}`} className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.merchant}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                          <span>Vence {dayLabel(item.due_date)}</span>
                          {card ? <CardChip card={card} /> : null}
                          <Tag>
                            {item.installment_number} de {item.installments}
                            {item.installment_number >= item.installments ? " · última" : ""}
                          </Tag>
                        </div>
                      </div>
                      <p className="font-semibold tracking-[-0.03em]">{mxn(item.amount)}</p>
                    </div>
                  );
                })}
              </div>
            </details>
          </Card>
        ))}
        {months.length === 0 ? (
          <Card>
            <p className="text-muted">
              No hay mensualidades pendientes. Las compras a meses que registres aparecen aquí, mes por mes.
            </p>
          </Card>
        ) : null}
      </section>
    </div>
  );
}
