"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { Card, fieldClass, PageTitle } from "@/components/ui";
import { cardLabel } from "@/lib/cards";
import type { Tx } from "@/lib/data";
import { dayLabel, mxn } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { parseAmount } from "@/lib/transactions";

const MAX_RESULTS = 100;
const MIN_CHARS = 2;

/** Quita lo que PostgREST toma como sintaxis de filtro (coma, paréntesis, comodines) para que el texto sea solo texto. */
const safeTerm = (text: string) => text.replace(/[,()%*\\]/g, " ").trim();

/** Busca comercio, nota o monto exacto en todos los meses. */
export default function Buscar() {
  const { finance, uid, scope } = useFinance();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Tx[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const term = safeTerm(query);
    if (term.length < MIN_CHARS) {
      setRows(null);
      return;
    }
    let stale = false;
    const amount = parseAmount(term);
    const filters = [`merchant.ilike.%${term}%`, `notes.ilike.%${term}%`, ...(amount !== null ? [`amount.eq.${amount}`] : [])];
    const timer = setTimeout(() => {
      supabase.from("transactions")
        .select("id,owner_id,card_id,category_id,merchant,amount,occurred_at,payment_mode,installments,installment_number,status,source")
        .or(filters.join(","))
        .order("occurred_at", { ascending: false })
        .limit(MAX_RESULTS)
        .then(({ data, error: failed }) => {
          if (stale) return;
          setError(failed ? "No se pudo buscar. Revisa tu conexión." : null);
          setRows((data ?? []) as Tx[]);
        });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query]);

  const shown = (rows ?? []).filter((t) => scope === "both" || t.owner_id === uid);

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Buscar" back={{ href: "/gastos", label: "Gastos" }} />
      <input className={fieldClass} type="search" autoFocus aria-label="Buscar" placeholder="Comercio, nota o monto" value={query}
        onChange={(e) => setQuery(e.target.value)} />
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {rows === null && !error ? <p className="mt-3 text-muted">Escribe al menos {MIN_CHARS} letras o un monto exacto.</p> : null}
      {rows !== null && shown.length === 0 && !error ? <p className="mt-3 text-muted">Sin resultados.</p> : null}
      {rows !== null && rows.length >= MAX_RESULTS ? <p className="mt-3 text-sm text-muted">Se muestran los {MAX_RESULTS} más recientes.</p> : null}
      <div className="mt-3 flex flex-col gap-2">
        {shown.map((t) => {
          const card = finance.cards.find((c) => c.id === t.card_id);
          const body = (
            <Card className="flex items-center justify-between gap-3 !p-3.5">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{t.merchant}</span>
                <span className="block truncate text-xs text-muted">{[dayLabel(t.occurred_at.slice(0, 10)), card && cardLabel(card)].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 font-bold">{mxn(t.amount)}</span>
            </Card>
          );
          return t.owner_id === uid ? <Link key={t.id} href={`/gasto?id=${t.id}`}>{body}</Link> : <div key={t.id}>{body}</div>;
        })}
      </div>
    </div>
  );
}
