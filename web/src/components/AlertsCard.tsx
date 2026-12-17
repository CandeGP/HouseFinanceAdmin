"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { buildAlerts, type Alert } from "@/lib/alerts";
import type { Finance } from "@/lib/data";
import { dayLabel, mxn } from "@/lib/format";
import { loanViews, type Loan, type LoanView, type Repayment } from "@/lib/loans";
import { supabase } from "@/lib/supabase";

const HREF: Record<Alert["kind"], string> = { cutoff: "/tarjetas", due: "/tarjetas", budget: "/tarjetas", loan: "/prestamos" };

/** Avisos de la app (corte, pago, presupuesto y préstamos): lo mismo que Android avisa con notificaciones. */
export function AlertsCard({ finance, uid, today }: { finance: Finance; uid: string; today: string }) {
  const [loans, setLoans] = useState<LoanView[]>([]);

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
  if (alerts.length === 0) return null;

  return (
    <Card className="mt-4 !p-4">
      <h2 className="mb-2 text-sm font-semibold text-muted">Avisos</h2>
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
    </Card>
  );
}
