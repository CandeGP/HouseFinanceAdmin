"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertsBell } from "@/components/AlertsBell";
import { setAside } from "@/lib/goals";
import { RecurringCard, type Rule } from "@/components/RecurringCard";
import { ScopeToggle, useFinance } from "@/components/Shell";
import { Bar, Card, CardChip, PageTitle, Tag, fieldClass } from "@/components/ui";
import { dailyAllowance } from "@/lib/allowance";
import { cardAccent, cardLabel } from "@/lib/cards";
import { currentMonth, dayLabel, monthKey, monthLabel, mxn, todayIso } from "@/lib/format";
import { loanTotals, loanViews, type Loan, type Repayment } from "@/lib/loans";
import { debtTotal, dueLine, nextPayment, paymentObligations, quincenaTotals, type Quincena } from "@/lib/plan";
import { detectRecurring } from "@/lib/recurring";
import { supabase } from "@/lib/supabase";
import { parseAmount, spendingByCategory } from "@/lib/transactions";

const RECENT = 8;
const DONUT_SLICES = 4;
const SLICE_COLORS = ["#8b7cff", "#ff6fa8", "#3dd6d0", "#ffb547", "#8a8fa3"];

/** Lo que vence en una quincena; al tocarla se listan las tarjetas que la forman. */
function QuincenaCard({ title, range, quincena, highlight, onOpen }: {
  title: string; range: string; quincena: Quincena; highlight?: boolean; onOpen: () => void;
}) {
  return (
    <button onClick={onOpen} className={`rounded-[22px] p-4 text-left shadow-card ${highlight ? "bg-voltage text-on-voltage" : "border border-line text-white [background:linear-gradient(135deg,#4a4aa8,#2a4590)]"}`}>
      <p className="text-[12.5px] font-semibold opacity-85">{title}</p>
      <p className="mb-1.5 mt-2 text-[25px] font-extrabold tracking-[-0.04em]">{mxn(quincena.total).split(".")[0]}<span className="text-[15px]">.{mxn(quincena.total).split(".")[1]}</span></p>
      <p className="text-xs opacity-80">{range}</p>
      <p className="text-xs opacity-80">
        {quincena.cards === 0 ? "Nada pendiente" : quincena.cards === 1 ? "1 tarjeta" : `${quincena.cards} tarjetas`}
      </p>
      {quincena.overdue > 0 ? <p className="mt-1 text-sm font-semibold">Incluye {mxn(quincena.overdue)} vencido</p> : null}
    </button>
  );
}

/** Dona del gasto del mes: las categorías más grandes y el resto junto en «Otros». */
function SpendCard({ month, slices, total }: { month: string; slices: { label: string; total: number }[]; total: number }) {
  const rest = slices.slice(DONUT_SLICES).reduce((sum, s) => sum + s.total, 0);
  const shown = [...slices.slice(0, DONUT_SLICES), ...(rest > 0 ? [{ label: "Otros", total: rest }] : [])];
  let start = 0;
  const stops = shown.map((s, i) => {
    const from = start;
    start += (s.total / total) * 100;
    return `${SLICE_COLORS[i]} ${from}% ${start}%`;
  });
  return (
    <Card className="!p-5">
      <p className="text-sm text-muted">Gastado en {month}</p>
      <p className="text-3xl font-bold tracking-[-0.04em]">{mxn(total)}</p>
      <div className="mt-4 flex items-center gap-5">
        <div aria-hidden className="size-32 shrink-0 rounded-full"
          style={{ background: `conic-gradient(${stops.join(",")})`, mask: "radial-gradient(circle, transparent 55%, #000 56%)" }} />
        <ul className="min-w-0 flex-1 text-sm">
          {shown.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2 py-0.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: SLICE_COLORS[i] }} />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Lo que queda por día del ingreso del mes. El ingreso es opcional y vive en la cuenta, no en la base. */
function AllowanceCard({ income, spent, committed, today }: { income: number | null; spent: number; committed: number; today: string }) {
  const [saved, setSaved] = useState(income);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setSaved(income), [income]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const amount = parseAmount(text);
    if (amount === null) return setError("Escribe un monto mayor a cero, por ejemplo 20000");
    const { error: failed } = await supabase.auth.updateUser({ data: { monthly_income: amount } });
    if (failed) return setError("No se pudo guardar. Intenta otra vez.");
    setSaved(amount);
    setEditing(false);
    setError(null);
  }

  const form = (
    <form onSubmit={save} className="mt-3 flex gap-2">
      <input className={`${fieldClass} min-w-0 flex-1`} inputMode="decimal" aria-label="Ingreso mensual" placeholder="Tu ingreso mensual" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="rounded-full bg-accent px-5 font-semibold text-on-accent">Guardar</button>
    </form>
  );
  const a = saved ? dailyAllowance(saved, spent, committed, today) : null;
  return (
    <Card className="!p-5">
      <p className="text-sm text-muted">Puedes gastar hoy</p>
      {a ? (
        <>
          <p className="text-3xl font-bold tracking-[-0.04em]">{mxn(a.perDay)}</p>
          <p className="text-sm text-muted">
            {a.margin > 0 ? `Te quedan ${mxn(a.margin)} este mes, para ${a.daysLeft} día(s)` : `Ya pasaste tu ingreso por ${mxn(-a.margin)}`}
            {committed > 0 ? ` · incluye ${mxn(committed)} de cargos fijos` : ""}
          </p>
          {editing ? form : <button className="mt-2 py-1 text-sm font-semibold text-accent" onClick={() => { setText(String(saved)); setEditing(true); }}>Cambiar ingreso</button>}
        </>
      ) : (
        <>
          <p className="mt-1 text-muted">Dinos cuánto ganas al mes y te calculamos cuánto puedes gastar cada día. Solo lo ves tú.</p>
          {form}
        </>
      )}
      {error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </Card>
  );
}

function Entry({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="block">
      <Card className="flex items-center justify-between gap-3 !p-4">
        <span className="min-w-0">
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-muted">{detail}</span>
        </span>
        <span aria-hidden className="text-muted">›</span>
      </Card>
    </Link>
  );
}

export default function Resumen() {
  const { finance, uid, scope, solo, reload } = useFinance();
  const visible = (owner: string) => scope === "both" || owner === uid;
  const [loans, setLoans] = useState<{ loans: Loan[]; repayments: Repayment[] }>({ loans: [], repayments: [] });
  const [open, setOpen] = useState<"first" | "second" | null>(null);
  const [income, setIncome] = useState<number | null>(null);
  // «Puedes gastar hoy» está oculto salvo que se active en Cuenta.
  const [showAllowance, setShowAllowance] = useState(false);
  const [rules, setRules] = useState<Rule[]>([]);
  // Lo que se aparta al mes para tus metas de ahorro; si la tabla no responde, no resta nada.
  const [reserve, setReserve] = useState(0);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const value = Number(data.user?.user_metadata?.monthly_income);
      setIncome(value > 0 ? value : null);
      setShowAllowance(data.user?.user_metadata?.show_allowance === true);
    });
  }, []);

  useEffect(() => {
    supabase.from("savings_goals").select("target_amount,saved_amount,due_on").eq("owner_id", uid)
      .then(({ data }) => setReserve((data ?? []).reduce((sum, g) => sum + setAside(g, todayIso()).perMonth, 0)));
  }, [uid, finance]);

  // Cargos fijos confirmados: primero se crean los de este mes (van a Por revisar) y luego se leen las reglas.
  // Si la tabla o la función no responden, el resto del resumen sigue igual.
  const loadRules = useCallback(async () => {
    const { data } = await supabase.from("recurring_rules").select("id,merchant,amount,day_of_month").eq("owner_id", uid);
    setRules((data ?? []) as Rule[]);
  }, [uid]);
  useEffect(() => {
    supabase.rpc("materialize_recurring").then(({ data }) => {
      if (Number(data) > 0) reload();
      loadRules();
    });
    // «reload» no va en las dependencias: cambia al recargar y repetiría la llamada.
  }, [loadRules]);

  // Si los préstamos no cargan, el resto del resumen sigue funcionando.
  useEffect(() => {
    Promise.all([
      supabase.from("loans").select("id,owner_id,person,direction,amount,occurred_on,method,note,forgiven_at").limit(500),
      supabase.from("loan_repayments").select("id,owner_id,loan_id,amount,paid_on,method,note").limit(500),
    ]).then(([l, r]) => setLoans({ loans: (l.data ?? []) as Loan[], repayments: (r.data ?? []) as Repayment[] }));
  }, []);

  const month = currentMonth();
  const today = todayIso();
  const txs = finance.txs.filter((t) => visible(t.owner_id));
  const cards = finance.cards.filter((c) => visible(c.owner_id));
  const monthTxs = txs.filter((t) => t.status === "confirmed" && monthKey(t.occurred_at) === month);
  const monthTotal = monthTxs.reduce((sum, t) => sum + t.amount, 0);
  const pending = finance.txs.filter((t) => t.status === "pending_review" && t.owner_id === uid).length;
  const owed = loanTotals(loanViews(loans.loans.filter((l) => visible(l.owner_id)), loans.repayments));
  const household = finance.members.find((m) => m.user_id === uid)!.household_id;
  const mine = txs.filter((t) => t.owner_id === uid);
  const myRecurring = detectRecurring(mine, today);
  const monthEnd = `${month}-31`;
  const mySpent = mine.filter((t) => t.status === "confirmed" && monthKey(t.occurred_at) === month).reduce((sum, t) => sum + t.amount, 0);
  const myCommitted = myRecurring.filter((c) => c.nextExpected <= monthEnd).reduce((sum, c) => sum + c.amount, 0);

  const ranked = cards
    .flatMap((card) => {
      const est = finance.estimates[card.id];
      const status = finance.payStatus[card.id];
      return est ? [{ card, est, status, next: nextPayment(est, status, today), debt: debtTotal(est, status) }] : [];
    })
    .sort((a, b) => (a.next?.dueDate ?? a.est.due_date).localeCompare(b.next?.dueDate ?? b.est.due_date));
  const cycleTotal = ranked.reduce((sum, r) => sum + r.est.cycle_total, 0);

  // La quincena en curso (días 1 al 15 la 1ª; después la 2ª) va resaltada, igual que en la app.
  const firstActive = Number(today.slice(8, 10)) <= 15;
  const quincenas = quincenaTotals(
    cards.flatMap((c) => paymentObligations(finance.estimates[c.id], finance.payStatus[c.id], today).map((o) => ({ ...o, cardId: c.id }))),
    today,
  );
  const firstTitle = quincenas.nextFirstEnd ? "Próximo mes a pagar 1ª quincena" : "A pagar 1ª quincena";

  const categoryName = (id: string | null) => finance.categories.find((c) => c.id === id)?.name ?? "Sin categoría";
  const cardOf = (id: string | null) => finance.cards.find((c) => c.id === id);
  const slices = spendingByCategory(monthTxs, finance.categories);
  const ownerName = (id: string) => finance.members.find((m) => m.user_id === id)?.display_name;

  return (
    <>
      <PageTitle title="Resumen" actions={<><AlertsBell finance={finance} uid={uid} today={today} /><ScopeToggle compact className="md:hidden" /></>} subtitle={solo ? monthLabel(month) : `${monthLabel(month)} · ${scope === "both" ? "los dos" : "solo lo tuyo"}`} />

      {pending > 0 ? (
        <Link href="/revisar" className="mb-4 block rounded-2xl border-2 border-accent bg-card p-4 font-semibold">
          {pending} cobro(s) detectado(s) por revisar →
        </Link>
      ) : null}

      {cards.length === 0 ? (
        <Card className="mb-4">
          <p className="font-semibold">Aún no hay tarjetas</p>
          <p className="text-muted">Agrega tus tarjetas con su día de corte y de pago para ver cuánto pagarás.</p>
          <Link href="/tarjeta" className="mt-3 inline-block font-semibold text-accent">Agregar tarjeta</Link>
        </Card>
      ) : null}

      <section className="grid grid-cols-2 gap-3 md:gap-6">
        <QuincenaCard title={firstTitle} range={quincenas.nextFirstEnd ? `Vence del 1 al ${dayLabel(quincenas.nextFirstEnd)}` : "Vence del 1 al 15"}
          quincena={quincenas.first} highlight={firstActive} onOpen={() => setOpen(open === "first" ? null : "first")} />
        <QuincenaCard title="A pagar 2ª quincena" range="Vence del 16 a fin de mes" quincena={quincenas.second}
          highlight={!firstActive} onOpen={() => setOpen(open === "second" ? null : "second")} />
      </section>
      {open ? (
        <Card className="mt-3 !p-4">
          <p className="font-bold">{open === "first" ? firstTitle : "A pagar 2ª quincena"}</p>
          {quincenas[open].payments.length === 0 ? <p className="text-muted">Nada pendiente en esta quincena.</p> : null}
          {quincenas[open].payments.map((p, i) => (
            <div key={i} className="mt-2">
              <div className="flex justify-between gap-3 font-semibold">
                <span className="truncate">{cardOf(p.cardId!)?.name}</span>
                <span>{mxn(p.amount)}</span>
              </div>
              <p className={`text-sm ${p.overdue ? "text-red-600 dark:text-red-400" : "text-muted"}`}>{dueLine(p, dayLabel)}</p>
            </div>
          ))}
        </Card>
      ) : null}


      {showAllowance ? <section className="mt-4"><AllowanceCard income={income} spent={mySpent} committed={myCommitted + reserve} today={today} /></section> : null}

      <section className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-6">
        {monthTotal > 0 ? <SpendCard month={monthLabel(month)} slices={slices} total={monthTotal} /> : null}
        <div className="flex flex-col gap-3">
          {owed.owedToYou > 0 || owed.youOwe > 0 ? (
            <Entry href="/prestamos" title="Por cobrar"
              detail={[owed.owedToYou > 0 ? `Te deben ${mxn(owed.owedToYou)}` : "", owed.youOwe > 0 ? `Debes ${mxn(owed.youOwe)}` : ""].filter(Boolean).join(" · ")} />
          ) : null}
          <Entry href="/meses" title="Compras a meses" detail="Mensualidades de los próximos meses" />
          <Entry href="/revisar" title="Posibles duplicados" detail="Cargos que parecen registrados dos veces" />
        </div>
      </section>

      <RecurringCard charges={myRecurring} rules={rules} household={household} uid={uid} onChange={loadRules} />

      {ranked.length > 0 ? <h2 className="mb-3 mt-8 text-xl font-semibold">Tarjetas por pagar</h2> : null}
      <section className="grid gap-3 md:grid-cols-2 md:gap-6">
        {ranked.map(({ card, est, status, next, debt }) => {
          const usage = est.credit_limit > 0 ? (debt / est.credit_limit) * 100 : 0;
          return (
            <Link key={card.id} href={`/detalle?card=${card.id}`} className="block">
              <Card className="!p-4" style={{ borderTop: `6px solid ${cardAccent(card)}` }}>
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-bold">{card.name}</span>
                    <span className="block truncate text-sm text-muted">{cardLabel(card)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xl font-bold">{mxn(next?.amount ?? est.cycle_total)}</span>
                    <span className="block text-xs text-muted">Pago del mes{solo ? "" : ` · de ${ownerName(card.owner_id)}`}</span>
                  </span>
                </div>
                {next ? <p className={`mt-3 text-sm font-semibold ${next.overdue ? "text-red-600 dark:text-red-400" : ""}`}>{dueLine(next, dayLabel)}</p> : null}
                <p className="text-sm font-bold">Debes en total: {mxn(debt)}</p>
                {status?.status === "untracked" ? <p className="text-sm text-muted">Corte anterior sin registro de pago</p> : null}
                <div className="mt-2"><Bar pct={Math.min(usage, 100)} /></div>
                <p className="mt-1 text-xs text-muted">
                  Uso: {usage.toFixed(1)}% de {mxn(est.credit_limit)} · {cycleTotal > 0 ? Math.round((est.cycle_total / cycleTotal) * 100) : 0}% del gasto total
                </p>
              </Card>
            </Link>
          );
        })}
      </section>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl font-semibold tracking-[-0.03em]">Últimos movimientos</h2>
        <Card className="divide-y divide-line p-0">
          {txs.slice(0, RECENT).map((t) => (
            <Link key={t.id} href={`/gasto?id=${t.id}`} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{t.merchant}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span>{dayLabel(t.occurred_at)}</span>
                  {cardOf(t.card_id) ? <CardChip card={cardOf(t.card_id)!} /> : null}
                  <Tag>{categoryName(t.category_id)}</Tag>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {t.status === "pending_review" ? <Tag>Por revisar</Tag> : null}
                <span className="whitespace-nowrap font-semibold tracking-[-0.03em]">−{mxn(t.amount)}</span>
              </div>
            </Link>
          ))}
          {txs.length === 0 ? <p className="p-6 text-muted">Todavía no hay movimientos.</p> : null}
        </Card>
      </section>
    </>
  );
}
