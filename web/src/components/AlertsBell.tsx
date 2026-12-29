"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildAlerts, type Alert } from "@/lib/alerts";
import type { Finance } from "@/lib/data";
import { dayLabel, mxn } from "@/lib/format";
import { loanViews, type Loan, type LoanView, type Repayment } from "@/lib/loans";
import { supabase } from "@/lib/supabase";

const HREF: Record<Alert["kind"], string> = { cutoff: "/tarjetas", due: "/tarjetas", budget: "/tarjetas", loan: "/prestamos" };

/** Avisos de la app (corte, pago, presupuesto y préstamos): lo mismo que Android avisa con notificaciones. */
export function AlertsBell({ finance, uid, today }: { finance: Finance; uid: string; today: string }) {
  const [loans, setLoans] = useState<LoanView[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from("loans").select("id,owner_id,person,direction,amount,occurred_on,method,note,forgiven_at").eq("owner_id", uid).limit(500),
      supabase.from("loan_repayments").select("id,owner_id,loan_id,amount,paid_on,method,note").eq("owner_id", uid).limit(500),
    ]).then(([l, r]) => {
      if (!l.error && !r.error) setLoans(loanViews(l.data as Loan[], r.data as Repayment[]));
    });
  }, [uid]);

  const alerts = buildAlerts({
    cards: finance.cards.filter((c) => c.owner_id === uid),
    estimates: finance.estimates, payStatus: finance.payStatus, monthSpend: finance.monthSpend,
    loans, today, money: mxn, dayLabel,
  });
  return (
    <div onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        aria-label={alerts.length > 0 ? `Avisos (${alerts.length})` : "Avisos"}
        className="relative grid size-11 place-items-center rounded-full bg-mist">
        <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0" />
        </svg>
        {alerts.length > 0 ? (
          <span aria-hidden className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {alerts.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <>
          <button type="button" aria-label="Cerrar avisos" className="fixed inset-0 z-40 bg-[#080618]/60" onClick={() => setOpen(false)} />
          {/* Se ancla a la fila del título, no a la campana: así no se sale de la pantalla. */}
          <div className="absolute right-0 top-full z-50 mt-2 max-h-[65dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-line bg-card-solid p-4 shadow-nav">
            <h2 className="mb-2 text-sm font-semibold text-muted">Avisos</h2>
            {alerts.length === 0 ? <p className="text-muted">No tienes avisos.</p> : null}
            <ul className="flex flex-col divide-y divide-line">
              {alerts.map((a) => (
                <li key={a.key}>
                  <Link href={HREF[a.kind]} className="block py-2.5">
                    <span className="block font-semibold">{a.title}</span>
                    <span className="block text-sm text-muted">{a.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
