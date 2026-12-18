"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useFinance } from "@/components/Shell";
import { BackLabel, Card, fieldClass, primaryButton } from "@/components/ui";
import { dayLabel, mxn } from "@/lib/format";
import { evidencePath, MAX_EVIDENCE_BYTES } from "@/lib/payments";
import { extractPdfText } from "@/lib/pdf";
import {
  addDays, detectCardPayments, parseStatement, previousCutoff, reconcile, type ParsedStatement, type StatementTx,
} from "@/lib/statement";
import { supabase } from "@/lib/supabase";

const heading = "text-sm font-bold";
const WINDOW_DAYS = 7;
const PERIOD_DAYS = 31;

/** Importar un estado de cuenta: se lee aquí, se compara y no cambia nada hasta confirmar. */
export default function Estado() {
  const router = useRouter();
  const { finance, uid, reload } = useFinance();
  const cards = finance.cards.filter((c) => c.owner_id === uid && c.kind !== "debit");
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedStatement | null>(null);
  const [cardId, setCardId] = useState("");
  const [data, setData] = useState<{ txs: StatementTx[]; paid: { amount: number }[] } | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ movements: number; installments: number; payments: number } | null>(null);

  async function pick(chosen: File | undefined) {
    if (!chosen) return;
    setMessage(null);
    setParsed(null);
    setData(null);
    if (chosen.size > MAX_EVIDENCE_BYTES) return setMessage("El PDF pesa más de 10 MB.");
    setBusy(true);
    let text = "";
    try {
      text = await extractPdfText(chosen);
    } catch {
      setBusy(false);
      return setMessage("No se pudo abrir el archivo PDF.");
    }
    setBusy(false);
    if (!text.trim()) return setMessage("No pude leer texto en este PDF. Usa el PDF original del banco; los escaneados solo se leen en Android.");
    const result = parseStatement(text);
    if (!result) return setMessage("Este PDF no parece un estado de cuenta compatible (no encontré la fecha de corte).");
    setFile(chosen);
    setParsed(result);
    setExcluded(new Set());
    const last4 = result.summary.cardLast4;
    setCardId(cards.find((c) => last4 && (c.last4 === last4 || c.alt_last4?.includes(last4)))?.id ?? "");
  }

  useEffect(() => {
    if (!parsed || !cardId) return setData(null);
    let stale = false;
    const end = parsed.summary.periodEnd ?? parsed.summary.cutoffDate;
    const start = parsed.summary.periodStart ?? addDays(end, -PERIOD_DAYS);
    Promise.all([
      supabase.from("transactions").select("id,card_id,merchant,amount,occurred_at,payment_mode")
        .gte("occurred_at", addDays(start, -WINDOW_DAYS)).lte("occurred_at", addDays(end, WINDOW_DAYS)),
      supabase.from("card_payments").select("amount").eq("card_id", cardId).eq("cutoff_date", previousCutoff(parsed.summary)),
    ]).then(([txs, paid]) => {
      if (stale) return;
      // Sin esta comparación se importaría todo duplicado: si falla, no se deja continuar.
      if (txs.error || paid.error) return setMessage("No se pudieron leer tus gastos. Elige el PDF otra vez.");
      setData({ txs: txs.data as StatementTx[], paid: paid.data as { amount: number }[] });
    });
    return () => { stale = true; };
  }, [parsed, cardId]);

  const rec = useMemo(() => (parsed && data ? reconcile(parsed, data.txs, cardId) : null), [parsed, data, cardId]);
  const payments = useMemo(() => (parsed && data ? detectCardPayments(parsed.movements, data.paid) : []), [parsed, data]);

  const toggle = (key: string) => setExcluded((old) => {
    const next = new Set(old);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  const row = (key: string, text: string) => (
    <label key={key} className="flex items-start gap-3 py-2">
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--accent)]" checked={!excluded.has(key)} onChange={() => toggle(key)} />
      <span className="min-w-0 break-words">{text}</span>
    </label>
  );

  async function importAll() {
    if (!parsed || !rec || !file) return setMessage("Selecciona a qué tarjeta pertenece este estado de cuenta");
    const household = finance.members.find((m) => m.user_id === uid)!.household_id;
    const path = evidencePath(household, uid, `statement-${crypto.randomUUID()}`, "application/pdf");
    setBusy(true);
    setMessage(null);
    // Igual que Android: se guarda una copia privada del PDF como comprobante de la importación.
    const upload = await supabase.storage.from("evidence").upload(path!, file, { contentType: "application/pdf" });
    if (upload.error) {
      setBusy(false);
      return setMessage("No se pudo subir el PDF. Revisa tu conexión e intenta otra vez.");
    }
    const s = parsed.summary;
    const { data: result, error } = await supabase.rpc("import_statement", {
      p_card: cardId,
      p_statement: {
        bank: s.bank, card_last4: s.cardLast4, period_start: s.periodStart, period_end: s.periodEnd, cutoff_date: s.cutoffDate,
        due_date: s.dueDate, credit_limit: s.creditLimit, pay_no_interest: s.payNoInterest, minimum_payment: s.minimumPayment,
        file_path: path,
      },
      p_movements: rec.missingInApp.filter((_, i) => !excluded.has(`m${i}`))
        .map((m) => ({ date: m.operationDate, description: m.description, amount: m.amount })),
      p_installments: rec.missingInstallments.map((i) => ({
        purchase_date: i.purchaseDate, description: i.description, original_amount: i.originalAmount, current: i.current, total: i.total,
      })),
    });
    if (error) {
      await supabase.storage.from("evidence").remove([path!]);
      setBusy(false);
      return setMessage("No se pudo importar el estado. No se guardó ningún cambio.");
    }
    const chosen = payments.filter((p, i) => !p.alreadyRegistered && !excluded.has(`p${i}`));
    let registered = 0;
    if (chosen.length > 0) {
      const { data: rows, error: failed } = await supabase.from("card_payments").insert(chosen.map((p) => ({
        household_id: household, owner_id: uid, card_id: cardId, cutoff_date: previousCutoff(s), amount: p.amount,
        // El estado solo trae la fecha: a mediodía para no cruzar de día.
        paid_at: new Date(`${p.movement.operationDate}T12:00`).toISOString(),
        method: "transfer", destination: "cycle", notes: `Del estado de cuenta: ${p.movement.description}`,
      }))).select("id");
      if (failed || !rows?.length) setMessage("El estado se importó, pero no pude registrar los pagos.");
      else registered = chosen.length;
    }
    setBusy(false);
    setDone({ ...(result as { movements: number; installments: number }), payments: registered });
    reload();
  }

  const back = <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/tarjetas"))} className="inline-flex min-h-11 items-center font-semibold text-accent"><BackLabel /></button>;

  if (done) {
    return (
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-bold">Listo</h1>
        <p className="mt-2">Se agregaron {done.movements} cargo(s) y {done.installments} compra(s) a meses.</p>
        {done.payments > 0 ? <p>Se registraron {done.payments} pago(s) a la tarjeta.</p> : null}
        <p className="text-muted">La tarjeta quedó con el corte, pago y límite de tu estado de cuenta.</p>
        {message ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{message}</p> : null}
        <Link href="/tarjetas" className={`${primaryButton} mt-5 block text-center`}>Cerrar</Link>
      </div>
    );
  }

  const s = parsed?.summary;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-3">
      <div className="flex items-center justify-between">
        {back}
        <h1 className="text-lg font-bold">Estado de cuenta</h1>
        <span className="w-12" />
      </div>
      <p className="text-muted">
        Sube el PDF de tu estado de cuenta. Se lee en tu dispositivo y se compara con tus gastos sin cambiar nada hasta que
        confirmes; al importar se guarda una copia privada.
      </p>
      <label className="block">
        <span className="sr-only">Archivo PDF</span>
        <input type="file" accept="application/pdf" disabled={busy} className={`${fieldClass} min-w-0`}
          onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {busy && !parsed ? <p className="text-muted">Leyendo PDF…</p> : null}
      {message ? <p className="text-sm text-red-600 dark:text-red-400">{message}</p> : null}

      {s && parsed ? (
        <>
          <Card className="!p-4">
            <p className="font-bold">{[s.bank, s.cardLast4 ? `•••• ${s.cardLast4}` : null].filter(Boolean).join(" ") || "Estado de cuenta"}</p>
            {s.periodStart && s.periodEnd ? <p>Periodo: {dayLabel(s.periodStart)} – {dayLabel(s.periodEnd)}</p> : null}
            <p>Corte: {dayLabel(s.cutoffDate)}</p>
            {s.dueDate ? <p>Fecha límite de pago: {dayLabel(s.dueDate)}</p> : null}
            {s.payNoInterest !== null ? <p>Para no generar intereses: {mxn(s.payNoInterest)}</p> : null}
            {s.minimumPayment !== null ? <p>Pago mínimo: {mxn(s.minimumPayment)}</p> : null}
            {s.creditLimit !== null ? <p>Límite de crédito: {mxn(s.creditLimit)}</p> : null}
          </Card>
          <label className="text-sm font-semibold">
            Tarjeta de la app
            <select className={`${fieldClass} mt-1`} value={cardId} disabled={busy} onChange={(e) => { setCardId(e.target.value); setExcluded(new Set()); }}>
              <option value="">Elige la tarjeta</option>
              {cards.map((c) => <option key={c.id} value={c.id}>{c.name} •••• {c.last4}</option>)}
            </select>
          </label>
        </>
      ) : null}

      {rec ? (
        <>
          <Card className="!p-4">
            <p className={heading}>Ya registrados</p>
            <p className="text-muted">{rec.matched.length} cargo(s) coinciden con lo que ya tienes.</p>
          </Card>
          <Card className="!p-4">
            <p className={heading}>Faltan en la app ({rec.missingInApp.length})</p>
            {rec.missingInApp.length === 0 ? <p className="text-muted">Nada: todo lo del estado ya está registrado.</p> : null}
            {rec.missingInApp.map((m, i) => row(`m${i}`, `${dayLabel(m.operationDate)} · ${m.description} · ${mxn(m.amount)}`))}
          </Card>
          {rec.missingInstallments.length > 0 ? (
            <Card className="!p-4">
              <p className={heading}>Compras a meses por registrar ({rec.missingInstallments.length})</p>
              {rec.missingInstallments.map((x, i) => <p key={i} className="py-1">{x.description} · pago {x.current} de {x.total} · {mxn(x.originalAmount)}</p>)}
            </Card>
          ) : null}
          {rec.matchedInstallments.length > 0 ? <p className="text-sm text-muted">{rec.matchedInstallments.length} compra(s) a meses ya estaban registradas.</p> : null}
          {payments.length > 0 ? (
            <Card className="!p-4">
              <p className={heading}>Pagos a la tarjeta detectados ({payments.length})</p>
              <p className="text-sm text-muted">Se registran como pago del corte del {dayLabel(previousCutoff(parsed!.summary))}, que es el saldo que liquidan.</p>
              {payments.map((p, i) => p.alreadyRegistered
                ? <p key={i} className="py-1 text-muted">{dayLabel(p.movement.operationDate)} · {mxn(p.amount)} · ya lo tenías registrado</p>
                : row(`p${i}`, `${dayLabel(p.movement.operationDate)} · ${p.movement.description} · ${mxn(p.amount)}`))}
            </Card>
          ) : null}
          {rec.refunded.length > 0 ? <p className="text-sm text-muted">Compras devueltas (no se importan): {rec.refunded.map((p) => `${p.charge.description} ${mxn(p.charge.amount)}`).join(", ")}.</p> : null}
          {rec.refundedInApp.length > 0 ? (
            <p className="text-sm font-semibold">El banco devolvió gastos que ya tienes; conviene borrarlos: {rec.refundedInApp.map((t) => `${t.merchant} ${mxn(t.amount)}`).join(", ")}.</p>
          ) : null}
          {rec.refundsWithoutCharge.length > 0 ? <p className="text-sm text-muted">Otros abonos que bajan lo que debes: {mxn(-rec.refundsWithoutCharge.reduce((sum, m) => sum + m.amount, 0))}.</p> : null}
          {rec.notInStatement.length > 0 ? (
            <Card className="!p-4">
              <p className={heading}>En la app pero no en este estado ({rec.notInStatement.length})</p>
              {rec.notInStatement.map((t) => <p key={t.id} className="py-1">{dayLabel(t.occurred_at.slice(0, 10))} · {t.merchant} · {mxn(t.amount)}</p>)}
              <p className="text-sm text-muted">Pueden caer en el siguiente corte, o ser un duplicado o un error de captura.</p>
            </Card>
          ) : null}
          <button onClick={importAll} disabled={busy} className={primaryButton}>{busy ? "Importando…" : "Importar"}</button>
        </>
      ) : null}
    </div>
  );
}
