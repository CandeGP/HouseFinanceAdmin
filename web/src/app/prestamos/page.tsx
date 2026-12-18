"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Card, EditLabel, fieldClass, PageTitle, primaryButton } from "@/components/ui";
import { dayLabel, mxn, todayIso } from "@/lib/format";
import {
  ageLabel, filterFriends, friends, loanTotals, loanViews, reminderText, settlementPlan, validateLoan, validateRepayment,
  validateSplit, type Friend, type FriendFilter, type Loan, type LoanView, type Repayment,
} from "@/lib/loans";
import { supabase } from "@/lib/supabase";

const FILTERS: [FriendFilter, string][] = [["all", "Todos"], ["owesYou", "Te deben"], ["youOwe", "Debes"], ["settled", "Saldados"]];
const chip = (on: boolean) => `rounded-full border bg-card px-4 py-2 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line"}`;
const danger = "text-red-600 dark:text-red-400";
const methodName = (m: string) => (m === "cash" ? "Efectivo" : "Transferencia");

type Write = (query: PromiseLike<{ data: unknown[] | null; error: unknown }>) => Promise<boolean>;
type Form =
  | { kind: "loan"; person: string }
  | { kind: "split" }
  | { kind: "repay"; view: LoanView; editing?: Repayment };

export default function PrestamosPage() {
  return (
    <Suspense>
      <Prestamos />
    </Suspense>
  );
}

function Prestamos() {
  const { finance, uid, scope, solo } = useFinance();
  const router = useRouter();
  const asked = useSearchParams().get("new");
  const me = finance.members.find((m) => m.user_id === uid)!;
  const partner = finance.members.find((m) => m.household_id === me.household_id && m.user_id !== uid);
  const [data, setData] = useState<{ loans: Loan[]; repayments: Repayment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FriendFilter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [loans, repayments] = await Promise.all([
      supabase.from("loans").select("id,owner_id,person,direction,amount,occurred_on,method,note,forgiven_at")
        .order("occurred_on", { ascending: false }).limit(500),
      supabase.from("loan_repayments").select("id,owner_id,loan_id,amount,paid_on,method,note").order("paid_on", { ascending: false }).limit(500),
    ]);
    if (loans.error || repayments.error) return setError("No se pudieron cargar los préstamos.");
    setData({ loans: loans.data as Loan[], repayments: repayments.data as Repayment[] });
  }, []);
  useEffect(() => { load(); }, [load]);
  // El menú del «+» abre directo el formulario; se limpia la URL para que volver a tocarlo lo reabra.
  useEffect(() => {
    if (!asked) return;
    setForm(asked === "split" && !solo ? { kind: "split" } : { kind: "loan", person: "" });
    router.replace("/prestamos");
  }, [asked, solo, router]);

  /** Toda escritura confirma que tocó una fila: RLS puede rechazar en silencio. */
  const write: Write = async (request) => {
    setError(null);
    const { data: rows, error: failed } = await request;
    if (failed || !rows?.length) {
      setError("No se pudo guardar. Revisa tu conexión e intenta otra vez.");
      return false;
    }
    await load();
    return true;
  };

  const views = data ? loanViews(data.loans, data.repayments) : [];
  const visible = scope === "mine" ? views.filter((v) => v.loan.owner_id === uid) : views;
  const all = friends(visible, partner ? [partner.display_name] : []);
  const shown = filterFriends(all, filter, query);
  const totals = loanTotals(visible);

  async function settle(friend: Friend) {
    const plan = settlementPlan(friend, uid);
    const total = plan.reduce((t, v) => t + v.remaining, 0);
    if (!window.confirm(`¿Liquidar todo con ${friend.name}? Se registra un abono por lo que falta de ${plan.length} préstamo(s), ${mxn(total)} en total.`)) return;
    await write(supabase.from("loan_repayments").insert(plan.map((v) => ({
      household_id: me.household_id, owner_id: uid, loan_id: v.loan.id, amount: v.remaining, paid_on: todayIso(), method: "transfer", note: "Liquidación",
    }))).select("id"));
  }

  async function remind(friend: Friend) {
    const text = reminderText(friend, mxn)!;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNotice("Recordatorio copiado");
      }
    } catch {
      // Se cerró el menú de compartir.
    }
  }

  if (form) {
    return (
      <LoanForm form={form} people={[...new Set(views.map((v) => v.loan.person.trim()))]} partner={partner?.display_name}
        ids={{ household_id: me.household_id, owner_id: uid }} write={write} error={error}
        close={() => { setForm(null); setError(null); }} />
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Amigos y saldos" back={{ href: "/cuenta", label: "Cuenta" }} />
      {error ? <p className={`mb-3 text-sm ${danger}`}>{error}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Card className="!p-4">
          <p className="text-[13px] text-muted">Te deben</p>
          <p className="mt-1 text-[26px] font-extrabold tracking-[-0.03em] text-[#4cd98a]">{mxn(totals.owedToYou)}</p>
        </Card>
        <Card className="!p-4">
          <p className="text-[13px] text-muted">Debes</p>
          <p className="mt-1 text-[26px] font-extrabold tracking-[-0.03em] text-[#ffb547]">{mxn(totals.youOwe)}</p>
        </Card>
      </div>
      <div className="mt-3 flex gap-2">
        <button className={`${primaryButton} flex-1`} onClick={() => setForm({ kind: "loan", person: "" })}>Nuevo préstamo</button>
        {solo ? null : (
          <button className="flex-1 rounded-full border border-line bg-card py-3 font-semibold" onClick={() => setForm({ kind: "split" })}>Dividir cobro</button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button key={value} aria-pressed={filter === value} className={chip(filter === value)} onClick={() => setFilter(value)}>{label}</button>
        ))}
      </div>
      <input className={`${fieldClass} mt-3`} type="search" aria-label="Buscar" placeholder="Buscar por nombre" value={query} onChange={(e) => setQuery(e.target.value)} />
      {notice ? <p className="mt-2 text-sm text-muted">{notice}</p> : null}

      {!data && !error ? <p className="mt-4 text-muted">Cargando…</p> : null}
      {data && all.length === 0 ? (
        <p className="mt-4 text-muted">
          Aún no llevas cuentas con nadie. {solo ? "Registra un préstamo y la persona aparecerá aquí." : "Divide un cobro con tu pareja o registra un préstamo."}
        </p>
      ) : null}
      {data && all.length > 0 && shown.length === 0 ? <p className="mt-4 text-muted">Nadie coincide con ese filtro o búsqueda.</p> : null}

      <div className="mt-3 flex flex-col gap-2">
        {shown.map((friend) => {
          const expanded = open === friend.name;
          return (
            <Card key={friend.name} className="!p-4">
              <button className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : friend.name)}>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{friend.name}{friend.isPartner ? " · Pareja" : ""}</span>
                  <span className="block text-xs text-muted">
                    {friend.openLoans === 0 ? "Sin préstamos abiertos" : friend.openLoans === 1 ? "1 préstamo abierto" : `${friend.openLoans} préstamos abiertos`}
                    {" · "}{ageLabel(friend.lastActivity, todayIso())}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold">
                  {friend.net > 0 ? `Te debe ${mxn(friend.net)}` : friend.net < 0 ? `Le debes ${mxn(-friend.net)}` : friend.openLoans ? "A mano" : "Saldado"}
                </span>
              </button>

              {expanded ? (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="flex flex-wrap gap-2">
                    <button className={chip(false)} onClick={() => setForm({ kind: "loan", person: friend.name })}>Nuevo préstamo</button>
                    {friend.net > 0 ? <button className={chip(false)} onClick={() => remind(friend)}>Recordar</button> : null}
                    {settlementPlan(friend, uid).length > 0 ? <button className={chip(false)} onClick={() => settle(friend)}>Liquidar todo</button> : null}
                  </div>
                  {friend.loans.map((view) => {
                    const { loan } = view;
                    const mine = loan.owner_id === uid;
                    return (
                      <div key={loan.id} className="mt-4">
                        <p className="font-semibold">{loan.direction === "lent" ? "Le prestaste" : "Te prestó"} {mxn(loan.amount)}</p>
                        <p className="text-sm text-muted">{dayLabel(loan.occurred_on)} · {methodName(loan.method)}{loan.note ? ` · ${loan.note}` : ""}</p>
                        <p className="text-sm font-semibold">
                          {view.state === "settled" ? "Liquidado ✓" : view.state === "forgiven" ? "Perdonado (ya no cuenta como deuda)" : `Falta ${mxn(view.remaining)}`}
                        </p>
                        {view.repayments.map((r) => (
                          <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                            <span>Abono {mxn(r.amount)} · {dayLabel(r.paid_on)}</span>
                            {mine ? (
                              <span className="flex gap-3 font-semibold">
                                <button className="inline-flex min-h-11 items-center text-accent" onClick={() => setForm({ kind: "repay", view, editing: r })}><EditLabel /></button>
                                <button className={`py-2 ${danger}`} onClick={() => {
                                  if (window.confirm(`¿Borrar este abono de ${mxn(r.amount)}? Vuelve a faltar ese monto.`)) write(supabase.from("loan_repayments").delete().eq("id", r.id).select("id"));
                                }}>Borrar</button>
                              </span>
                            ) : null}
                          </div>
                        ))}
                        {mine ? (
                          <div className="flex gap-4 text-sm font-semibold">
                            {view.state === "open" ? <button className="py-2 text-accent" onClick={() => setForm({ kind: "repay", view })}>Abonar</button> : null}
                            {view.state !== "settled" ? (
                              <button className="py-2 text-accent" onClick={() => write(supabase.from("loans")
                                .update({ forgiven_at: view.state === "forgiven" ? null : new Date().toISOString() }).eq("id", loan.id).select("id"))}>
                                {view.state === "forgiven" ? "Reabrir" : "Perdonar"}
                              </button>
                            ) : null}
                            <button className={`py-2 ${danger}`} onClick={() => {
                              if (window.confirm(`¿Borrar el préstamo de ${mxn(loan.amount)} con ${loan.person}? También se borran sus abonos.`)) write(supabase.from("loans").delete().eq("id", loan.id).select("id"));
                            }}>Borrar préstamo</button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function LoanForm({ form, people, partner, ids, write, error, close }: {
  form: Form;
  people: string[];
  partner?: string;
  ids: { household_id: string; owner_id: string };
  write: Write;
  error: string | null;
  close: () => void;
}) {
  const editing = form.kind === "repay" ? form.editing : undefined;
  // Al editar, el tope incluye lo que ese mismo abono ya cubría.
  const remaining = form.kind === "repay" ? form.view.remaining + Number(editing?.amount ?? 0) : 0;
  const [person, setPerson] = useState(form.kind === "loan" ? form.person : "");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState(editing ? Number(editing.amount).toFixed(2) : "");
  const [share, setShare] = useState("");
  const [direction, setDirection] = useState<"lent" | "borrowed">("lent");
  const [method, setMethod] = useState<"transfer" | "cash">(editing?.method ?? "transfer");
  const [date, setDate] = useState(editing?.paid_on ?? todayIso());
  const [note, setNote] = useState(editing?.note ?? "");
  const [invalid, setInvalid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setInvalid(null);
    const today = todayIso();
    const extra = { method, note: note.trim() || null };
    let request: Parameters<Write>[0];
    if (form.kind === "split") {
      const result = validateSplit(concept, amount, share);
      if (!result.ok) return setInvalid(result.error);
      request = supabase.from("loans").insert({
        ...ids, person: partner, direction: "lent", amount: result.share, occurred_on: today, method: "transfer",
        note: `Dividido: ${result.concept} (total ${mxn(result.total)})`,
      }).select("id");
    } else if (form.kind === "loan") {
      const result = validateLoan(person, amount, date, today);
      if (!result.ok) return setInvalid(result.error);
      request = supabase.from("loans").insert({ ...ids, ...extra, person: result.person, direction, amount: result.amount, occurred_on: date }).select("id");
    } else {
      const result = validateRepayment(amount, remaining, date, today, mxn);
      if (!result.ok) return setInvalid(result.error);
      const values = { ...extra, amount: result.amount, paid_on: date };
      request = editing
        ? supabase.from("loan_repayments").update(values).eq("id", editing.id).select("id")
        : supabase.from("loan_repayments").insert({ ...ids, ...values, loan_id: form.view.loan.id }).select("id");
    }
    setBusy(true);
    const ok = await write(request);
    setBusy(false);
    if (ok) close();
  }

  const title = form.kind === "split" ? "Dividir cobro" : form.kind === "loan" ? "Nuevo préstamo" : editing ? "Editar abono" : `Abono de ${form.view.loan.person}`;
  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-md">
      <div className="mb-4 flex items-center justify-between gap-2">
        <button type="button" className="py-2 font-semibold text-accent" onClick={close}>Cancelar</button>
        <h1 className="truncate text-lg font-bold">{title}</h1>
        <span className="w-16" />
      </div>
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
        {form.kind === "split" ? (
          <>
            <input className={fieldClass} aria-label="¿Qué se pagó?" placeholder="¿Qué se pagó? Ej. Cena, súper" value={concept} onChange={(e) => setConcept(e.target.value)} />
            <input className={fieldClass} inputMode="decimal" aria-label="Total que pagaste" placeholder="Total que pagaste" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <input className={fieldClass} inputMode="decimal" aria-label={`Parte de ${partner}`} placeholder={`Parte de ${partner} (vacío = la mitad)`} value={share} onChange={(e) => setShare(e.target.value)} />
            <p className="text-sm text-muted">Se guarda como un préstamo a {partner}: lo ves como lo que te debe y puede abonar hasta liquidarlo.</p>
          </>
        ) : (
          <>
            {form.kind === "loan" ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(["lent", "borrowed"] as const).map((d) => (
                    <button type="button" key={d} aria-pressed={direction === d} className={chip(direction === d)} onClick={() => setDirection(d)}>
                      {d === "lent" ? "Le presté" : "Me prestaron"}
                    </button>
                  ))}
                </div>
                <input className={fieldClass} aria-label="Persona" placeholder="Persona" list="people" value={person} onChange={(e) => setPerson(e.target.value)} />
                <datalist id="people">{people.map((p) => <option key={p} value={p} />)}</datalist>
              </>
            ) : <p className="text-muted">Faltan {mxn(remaining)} de {mxn(form.view.loan.amount)}.</p>}
            <input className={fieldClass} inputMode="decimal" aria-label="Monto" placeholder="Monto (MXN)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <input className={`${fieldClass} min-w-0 appearance-none`} type="date" aria-label="Fecha" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              {(["transfer", "cash"] as const).map((m) => (
                <button type="button" key={m} aria-pressed={method === m} className={chip(method === m)} onClick={() => setMethod(m)}>{methodName(m)}</button>
              ))}
            </div>
            <input className={fieldClass} aria-label="Nota" placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
        {invalid || error ? <p className={`text-sm ${danger}`}>{invalid ?? error}</p> : null}
        <button type="submit" className={primaryButton}>{busy ? "Guardando…" : form.kind === "split" ? "Dividir" : "Guardar"}</button>
      </fieldset>
    </form>
  );
}
