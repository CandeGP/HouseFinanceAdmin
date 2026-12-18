"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { Card, EditLabel, fieldClass, PageTitle, primaryButton } from "@/components/ui";
import { dayLabel, mxn } from "@/lib/format";
import { findDuplicates, pairKey, type DuplicateTx } from "@/lib/loans";
import { supabase } from "@/lib/supabase";
import { suggestForMerchant } from "@/lib/transactions";

const DISMISSED_KEY = "dismissed_duplicates";
const LOOKBACK_DAYS = 90;
const danger = "text-red-600 dark:text-red-400";

interface Row extends DuplicateTx {
  owner_id: string;
  category_id: string | null;
}

const dismissedKeys = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
  } catch {
    return [];
  }
};

/** Cobros detectados en Android que esperan confirmación, y gastos que parecen registrados dos veces. */
export default function Revisar() {
  const { finance, uid, reload } = useFinance();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, { card?: string; category?: string }>>({});
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const cards = finance.cards.filter((c) => c.owner_id === uid);

  const load = useCallback(async () => {
    const since = new Date();
    since.setDate(since.getDate() - LOOKBACK_DAYS);
    const columns = "id,owner_id,card_id,category_id,merchant,amount,occurred_at,payment_mode,status,source";
    const [pending, recent] = await Promise.all([
      supabase.from("transactions").select(columns).eq("status", "pending_review").eq("owner_id", uid),
      supabase.from("transactions").select(columns).eq("status", "confirmed").gte("occurred_at", since.toISOString().slice(0, 10)).limit(1000),
    ]);
    if (pending.error || recent.error) return setError("No se pudieron cargar los cobros.");
    setRows([...(pending.data as Row[]), ...(recent.data as Row[])]);
  }, [uid]);
  useEffect(() => { load(); setDismissed(dismissedKeys()); }, [load]);

  const pending = rows?.filter((t) => t.status === "pending_review") ?? [];
  const history = (rows ?? []).filter((t) => t.status === "confirmed" && t.owner_id === uid && t.card_id)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const pairs = findDuplicates(rows ?? []).filter(([a, b]) => !dismissed.includes(pairKey(a, b)));

  // La tarjeta y categoría se sugieren con el último gasto del mismo comercio; solo se guardan al aprobar.
  const choice = (t: Row) => {
    const suggestion = suggestForMerchant(t.merchant, history);
    return {
      card: picked[t.id]?.card ?? t.card_id ?? (cards.some((c) => c.id === suggestion?.card_id) ? suggestion!.card_id! : ""),
      category: picked[t.id]?.category ?? t.category_id ?? suggestion?.category_id ?? "",
    };
  };

  async function approve(items: Row[]) {
    const ready = items.filter((t) => choice(t).card);
    if (ready.length === 0) return setError("Elige la tarjeta de cada cobro para poder aprobarlos");
    setBusy(true);
    setError(null);
    let failed = false;
    for (const t of ready) {
      const { card, category } = choice(t);
      const { error: e } = await supabase.rpc("confirm_capture", { p_tx: t.id, p_card: card, p_category: category || null });
      failed ||= Boolean(e);
    }
    setBusy(false);
    if (failed) setError("Algún cobro no se pudo aprobar.");
    else if (ready.length < items.length) setError(`${items.length - ready.length} sin tarjeta: elígela para aprobarlos`);
    await load();
    reload();
  }

  async function remove(t: Row, question: string) {
    if (!window.confirm(question)) return;
    setError(null);
    const { data, error: e } = await supabase.from("transactions").delete().eq("id", t.id).select("id");
    if (e || !data?.length) return setError("No se pudo borrar.");
    await load();
    reload();
  }

  function dismiss(key: string) {
    const next = [...dismissed, key];
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // Sin almacenamiento el par vuelve a salir al recargar.
    }
  }

  const cardName = (id: string | null) => finance.cards.find((c) => c.id === id)?.name ?? "";
  const describe = (t: Row) => `${dayLabel(t.occurred_at.slice(0, 10))} · ${t.merchant} · ${mxn(t.amount)}`;

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Por revisar" back={{ href: "/", label: "Resumen" }} />
      {error ? <p className={`mb-3 text-sm ${danger}`}>{error}</p> : null}
      {!rows && !error ? <p className="text-muted">Cargando…</p> : null}
      {rows && pending.length === 0 ? <p className="text-muted">No hay cobros por revisar.</p> : null}
      {pending.length > 1 ? (
        <button className={`${primaryButton} mb-3 w-full`} disabled={busy} onClick={() => approve(pending)}>Aprobar todos ({pending.length})</button>
      ) : null}
      <div className="flex flex-col gap-2">
        {pending.map((t) => {
          const value = choice(t);
          const pick = (patch: { card?: string; category?: string }) => setPicked((p) => ({ ...p, [t.id]: { ...p[t.id], ...patch } }));
          return (
            <Card key={t.id} className="!p-4">
              <p className="break-words font-semibold">{describe(t)}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <select className={`${fieldClass} min-w-0`} aria-label="Tarjeta" value={value.card} onChange={(e) => pick({ card: e.target.value })}>
                  <option value="">Tarjeta</option>
                  {cards.map((c) => <option key={c.id} value={c.id}>{c.name} ••{c.last4}</option>)}
                </select>
                <select className={`${fieldClass} min-w-0`} aria-label="Categoría" value={value.category} onChange={(e) => pick({ category: e.target.value })}>
                  <option value="">Categoría</option>
                  {finance.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm font-semibold">
                <button className={`py-2 ${danger}`} disabled={busy} onClick={() => remove(t, `¿Descartar ${t.merchant} por ${mxn(t.amount)}?`)}>Descartar</button>
                <Link href={`/gasto?id=${t.id}`} className="inline-flex min-h-11 items-center text-accent"><EditLabel /></Link>
                <button className="py-2 text-accent" disabled={busy} onClick={() => approve([t])}>Aprobar</button>
              </div>
            </Card>
          );
        })}
      </div>

      <h2 className="mb-2 mt-6 text-xs font-bold tracking-[0.08em] text-muted">POSIBLES DUPLICADOS</h2>
      {rows && pairs.length === 0 ? <p className="text-muted">No encontramos gastos repetidos en los últimos 90 días.</p> : null}
      <div className="flex flex-col gap-2">
        {pairs.map(([a, b]) => (
          <Card key={pairKey(a, b)} className="!p-4">
            <p className="text-xs text-muted">{cardName(a.card_id)}</p>
            {[a, b].map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 break-words text-sm">{describe(t)}</span>
                {t.owner_id === uid ? (
                  <button className={`shrink-0 py-2 text-sm font-semibold ${danger}`} onClick={() => remove(t, `¿Borrar ${describe(t)}?`)}>Borrar este</button>
                ) : null}
              </div>
            ))}
            <button className="py-2 text-sm font-semibold text-accent" onClick={() => dismiss(pairKey(a, b))}>No es duplicado</button>
          </Card>
        ))}
      </div>
    </div>
  );
}
