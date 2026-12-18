"use client";

import { GastosTabs } from "@/components/Dock";
import { useFinance } from "@/components/Shell";
import { Bar, Card, CardChip, PageTitle, Tag } from "@/components/ui";
import { dayLabel, monthLabel, mxn } from "@/lib/format";
import { pendingInstallments, projectInstallments } from "@/lib/plan";

const MONTHS_IN_CHART = 5;
const compact = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`);
const monthShort = (key: string) => new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));

/** Calendario de compras a meses: lo que se paga de mensualidades en cada mes que viene. */
export default function Meses() {
  const { finance, uid, scope } = useFinance();
  const myCards = new Set(finance.cards.filter((c) => c.owner_id === uid).map((c) => c.id));
  const rows = finance.msi.filter((m) => scope === "both" || myCards.has(m.card_id));
  const months = projectInstallments(rows);
  const pending = pendingInstallments(months);
  const peak = Math.max(...months.map((m) => m.total), 1);
  const cardOf = (id: string) => finance.cards.find((c) => c.id === id);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Gastos" />
      <GastosTabs />

      <section className="rounded-[28px] p-5 text-on-voltage bg-voltage [background:linear-gradient(135deg,#ffe36e,#ffb547)]">
        <p className="text-base font-semibold">Te falta pagar de compras a meses</p>
        <p className="my-1 text-[34px] font-extrabold tracking-[-0.04em]">{mxn(pending.amount)}</p>
        <p className="text-base">
          {pending.installments} mensualidades{pending.lastMonth ? ` hasta ${monthLabel(pending.lastMonth)}` : ""}
        </p>
      </section>

      {months.length > 0 ? (
        <Card className="mt-3">
          <p className="mb-4 font-semibold">Mensualidades por mes</p>
          <div className="flex items-end gap-3" role="img" aria-label="Gráfica de mensualidades por mes">
            {months.slice(0, MONTHS_IN_CHART).map((m) => (
              <div key={m.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-semibold">{compact(m.total)}</span>
                <div className="flex h-28 w-full items-end">
                  <span className="w-full rounded-t-xl [background:linear-gradient(180deg,#8B7CFF,#FF6FA8)]" style={{ height: `${Math.max(4, (m.total / peak) * 100)}%` }} />
                </div>
                <span className="text-xs capitalize text-muted">{monthShort(m.key)}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <section className="mt-3 flex flex-col gap-3">
        {months.map((month, index) => (
          <Card key={month.key} className="p-0">
            <details open={index === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5">
                <div>
                  <p className="text-xl font-semibold first-letter:uppercase tracking-[-0.03em]">{monthLabel(month.key)}</p>
                  <p className="text-sm text-muted">
                    {month.items.length} mensualidades
                    {month.finishing > 0 ? ` · ${month.finishing} termina${month.finishing > 1 ? "n" : ""}` : ""}
                  </p>
                </div>
                <p className="text-xl font-bold tracking-[-0.03em]">{mxn(month.total)}</p>
              </summary>
              <div className="px-6 pb-4"><Bar pct={(month.total / peak) * 100} /></div>
              <div className="divide-y divide-line border-t border-line">
                {month.items.map((item) => {
                  const card = cardOf(item.card_id);
                  return (
                    <div key={`${item.transaction_id}-${item.due_date}`} className="flex items-center justify-between gap-4 px-6 py-4">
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
