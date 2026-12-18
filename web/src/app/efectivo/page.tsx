"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GastosTabs } from "@/components/Dock";
import { ScopeToggle, useFinance } from "@/components/Shell";
import { Card, MonthCard, PageTitle, primaryButton } from "@/components/ui";
import { currentMonth, dayLabel, mxn, shiftMonth } from "@/lib/format";
import type { PaymentMethod } from "@/lib/payments";
import { supabase } from "@/lib/supabase";

interface Payment {
  id: string;
  owner_id: string;
  method: PaymentMethod;
  amount: number;
  paid_at: string;
  concept: string;
  counterparty: string | null;
  evidence_path: string | null;
}

// Se conserva al ir a editar un pago y volver.
let lastMonth = "";

const when = (iso: string) => {
  const d = new Date(iso);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${dayLabel(date)} ${d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
};

export default function Efectivo() {
  const { finance, uid, scope } = useFinance();
  const [month, setMonth] = useState(() => lastMonth || currentMonth());
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    lastMonth = month;
    setPayments(null);
    setError(null);
    const [y, m] = month.split("-").map(Number);
    supabase
      .from("manual_payments")
      .select("id,owner_id,method,amount,paid_at,concept,counterparty,evidence_path")
      .gte("paid_at", new Date(y, m - 1, 1).toISOString())
      .lt("paid_at", new Date(y, m, 1).toISOString())
      .order("paid_at", { ascending: false })
      .then(({ data, error: failed }) => {
        if (stale) return;
        if (failed) setError("No se pudieron cargar los pagos. Revisa tu conexión.");
        setPayments((data ?? []) as Payment[]);
      });
    return () => { stale = true; };
  }, [month]);

  const items = (payments ?? []).filter((p) => scope === "both" || p.owner_id === uid);
  const missing = items.filter((p) => !p.evidence_path).length;
  const ownerName = (id: string) => finance.members.find((m) => m.user_id === id)?.display_name;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Gastos" actions={<ScopeToggle compact className="md:hidden" />} />
      <GastosTabs />
      <MonthCard month={month} total={items.reduce((sum, p) => sum + p.amount, 0)}
        hint={`${items.length} pagos${missing ? ` · ${missing} sin comprobante` : ""}`}
        onShift={(delta) => setMonth(shiftMonth(month, delta))} />
      <Link href="/prestamos" className="mt-3 flex min-h-14 items-center justify-between gap-3 rounded-3xl border border-line bg-card px-4 font-bold">
        <span aria-hidden>🤝</span>
        <span className="flex-1">Préstamos entre personas</span>
        <span aria-hidden className="text-muted">›</span>
      </Link>
      <Link href="/pago" className={`${primaryButton} mt-3 block text-center`}>Registrar pago</Link>

      <div className="mt-3 flex flex-col gap-2">
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        {payments === null ? <p className="text-muted">Cargando…</p> : null}
        {payments !== null && !error && items.length === 0 ? (
          <Card>
            <p className="font-semibold">Sin pagos este mes</p>
            <p className="text-muted">Registra pagos en efectivo o transferencia con su fecha, hora y comprobante.</p>
          </Card>
        ) : null}
        {items.map((p) => (
          // Los pagos de tu pareja se abren en modo de solo lectura (ahí se ve su comprobante).
          <Link key={p.id} href={`/pago?id=${p.id}`} className="block">
            <Card className="flex items-center gap-3 !p-3.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.concept}</span>
                <span className="block truncate text-xs text-muted">
                  {[p.method === "cash" ? "Efectivo" : "Transferencia", p.counterparty, when(p.paid_at),
                    p.owner_id === uid ? null : `de ${ownerName(p.owner_id) ?? "tu pareja"}`].filter(Boolean).join(" · ")}
                </span>
                <span className={`block text-xs font-bold ${p.evidence_path ? "text-accent" : "text-red-600 dark:text-red-400"}`}>
                  {p.evidence_path ? "Con comprobante" : "Sin comprobante"}
                </span>
              </span>
              <span className="whitespace-nowrap font-bold">{mxn(p.amount)}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
