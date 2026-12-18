"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CollapsibleHeader } from "@/components/CollapsibleHeader";
import { GastosTabs } from "@/components/Dock";
import { ScopeToggle, useFinance } from "@/components/Shell";
import { Bar, Card, Glyph, IconTile, MonthCard, PageTitle, Tag, fieldClass } from "@/components/ui";
import { cardLabel } from "@/lib/cards";
import { downloadCsv, toCsv } from "@/lib/csv";
import type { Tx } from "@/lib/data";
import { currentMonth, dayLabel, monthLabel, mxn, shiftMonth, todayIso } from "@/lib/format";
import { monthSummary, shareSummary } from "@/lib/monthSummary";
import { pushHistory, removeHistory, suggestions } from "@/lib/searchHistory";
import { supabase } from "@/lib/supabase";
import {
  dayTotals, filterAndSort, SORT_LABELS, spendingByCategory, type TxSort,
} from "@/lib/transactions";

type Item = Tx & { notes: string | null };

const HISTORY_KEY = "search_history";

// En pantallas muy angostas exportar y compartir se ocultan.
const WIDE_ONLY = "max-[379px]:hidden";

// Mismo círculo turquesa de «Importar estado de cuenta» en Tarjetas.
const ROUND = "grid size-8 place-items-center rounded-full border border-line bg-card text-[#3DD6D0]";

// Se conserva al ir a editar un gasto y volver.
let lastView = { month: "", cardId: null as string | null, sort: "date" as TxSort, byCategory: false };

const lastDayOf = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const dayHeading = (iso: string) => {
  const yesterday = new Date(`${todayIso()}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (iso === todayIso()) return "HOY";
  return iso === yesterday.toISOString().slice(0, 10) ? "AYER" : dayLabel(iso).toUpperCase();
};

export default function Gastos() {
  const { finance, uid, scope, reload } = useFinance();
  const [view, setView] = useState(() => ({ ...lastView, month: lastView.month || currentMonth() }));
  const [monthItems, setMonthItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]")); } catch { /* historial ilegible: se empieza vacío */ }
  }, []);
  const updateHistory = (next: string[]) => { setHistory(next); localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); };
  // Se recuerda al salir del campo, y solo lo que encontró algo: no cada letra tecleada.
  const rememberSearch = () => {
    setFocused(false);
    if (query.trim().length >= 2 && visibleCount > 0) updateHistory(pushHistory(history, query));
  };
  const [suggesting, setSuggesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const change = (patch: Partial<typeof view>) => setView((v) => (lastView = { ...v, ...patch }));

  useEffect(() => {
    let stale = false;
    setMonthItems(null);
    setError(null);
    supabase
      .from("transactions")
      .select("id,owner_id,card_id,category_id,merchant,amount,occurred_at,payment_mode,installments,installment_number,status,source,notes")
      .gte("occurred_at", `${view.month}-01`)
      .lte("occurred_at", lastDayOf(view.month))
      .order("occurred_at", { ascending: false })
      .then(({ data, error: failed }) => {
        if (stale) return;
        if (failed) setError("No se pudieron cargar los gastos. Revisa tu conexión.");
        setMonthItems((data ?? []) as Item[]);
      });
    return () => { stale = true; };
  }, [view.month, finance]);

  async function suggestCategories() {
    const household = finance.members.find((m) => m.user_id === uid)?.household_id;
    if (!household) return;
    setSuggesting(true);
    setNotice(null);
    const { data, error: failed } = await supabase.rpc("apply_category_suggestions", { p_household: household });
    setSuggesting(false);
    if (failed) return setNotice("No se pudo categorizar. Intenta de nuevo.");
    setNotice(`${data} gasto(s) categorizados`);
    reload();
  }

  const cards = finance.cards.filter((c) => scope === "both" || c.owner_id === uid);
  const cardId = cards.some((c) => c.id === view.cardId) ? view.cardId : null;
  const needle = query.trim().toLowerCase();
  const visible = (monthItems ?? []).filter(
    (t) => (scope === "both" || t.owner_id === uid) && (needle === "" || t.merchant.toLowerCase().includes(needle)),
  );
  const visibleCount = visible.length;
  const ideas = suggestions(finance.txs.filter((t) => t.owner_id === uid).map((t) => t.merchant), 5);
  const items = filterAndSort(visible, cardId, view.sort);
  const total = items.filter((t) => t.status === "confirmed").reduce((sum, t) => sum + t.amount, 0);
  const totals = dayTotals(items);
  const categoryOf = (id: string | null) => finance.categories.find((c) => c.id === id);
  const ownerName = (id: string) => finance.members.find((m) => m.user_id === id)?.display_name;

  function exportCsv() {
    const rows = items.map((t) => [
      t.occurred_at, t.merchant, t.amount, cards.find((c) => c.id === t.card_id)?.name ?? "", categoryOf(t.category_id)?.name ?? "",
      t.payment_mode === "msi" ? "a meses" : "contado", t.payment_mode === "msi" ? `${t.installment_number ?? 1} de ${t.installments}` : "",
      t.status === "confirmed" ? "confirmado" : "por revisar", ownerName(t.owner_id) ?? "", t.notes ?? "",
    ]);
    downloadCsv(`gastos-${view.month}.csv`, toCsv([["Fecha", "Comercio", "Monto", "Tarjeta", "Categoría", "Tipo", "Mensualidad", "Estado", "De", "Notas"], ...rows]));
  }

  async function share() {
    setNotice(null);
    try {
      const done = await shareSummary(monthSummary({ title: monthLabel(view.month), items, categories: finance.categories, money: mxn }));
      if (done === "downloaded") setNotice("Imagen descargada");
    } catch {
      setNotice("No se pudo crear la imagen.");
    }
  }

  function row(t: Item) {
    const mine = t.owner_id === uid;
    const card = finance.cards.find((c) => c.id === t.card_id);
    const category = categoryOf(t.category_id);
    const detail = [card && cardLabel(card), category?.name, mine ? null : `de ${ownerName(t.owner_id) ?? "tu pareja"}`];
    const body = (
      <Card className="flex items-center gap-3 !p-3.5">
        <IconTile category={category?.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{t.merchant}</span>
          <span className="block truncate text-xs text-muted">{detail.filter(Boolean).join(" · ")}</span>
          {t.payment_mode === "msi" ? (
            <span className="block text-xs font-bold text-accent">
              MSI · mensualidad {t.installment_number ?? 1} de {t.installments}
            </span>
          ) : null}
          {t.notes ? <span className="line-clamp-2 text-sm text-muted">{t.notes}</span> : null}
          {t.status === "pending_review" ? <Tag>Por revisar</Tag> : null}
        </span>
        <span className="whitespace-nowrap font-bold">{mxn(t.amount)}</span>
      </Card>
    );
    return mine ? (
      <Link key={t.id} href={`/gasto?id=${t.id}`} className="block">{body}</Link>
    ) : (
      <div key={t.id}>{body}</div>
    );
  }

  const pill = (on: boolean) => `rounded-full border px-4 py-2 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line bg-card"}`;

  return (
    <div className="mx-auto max-w-2xl">
      <CollapsibleHeader parts={[
        { node: (
          <>
      <PageTitle compact title="Gastos" actions={
        <>
          <button type="button" onClick={exportCsv} disabled={items.length === 0} aria-label="Exportar CSV" title="Exportar CSV" className={`${ROUND} ${WIDE_ONLY} disabled:opacity-40`}>
            <Glyph d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14" className="size-4" />
          </button>
          <button type="button" onClick={share} disabled={items.length === 0} aria-label="Compartir resumen" title="Compartir resumen" className={`${ROUND} ${WIDE_ONLY} disabled:opacity-40`}>
            <Glyph d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" className="size-4" />
          </button>
          <ScopeToggle compact className="md:hidden" />
        </>
      } />
          </>
        ) },
        { hide: true, node: (
          <>
      <GastosTabs />
      <div className="grid grid-cols-2 gap-2">
        <select className={fieldClass} aria-label="Tarjeta" value={cardId ?? ""} onChange={(e) => change({ cardId: e.target.value || null })}>
          <option value="">Todas</option>
          {cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
        </select>
        <select className={fieldClass} aria-label="Orden" value={view.sort} onChange={(e) => change({ sort: e.target.value as TxSort })}>
          {Object.entries(SORT_LABELS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </div>
          </>
        ) },
        { node: (
          <>
      <MonthCard month={view.month} total={total} hint={`${items.length} movimientos`}
        onShift={(delta) => change({ month: shiftMonth(view.month, delta) })} />
          </>
        ) },
        { hide: true, node: (
          <>
      <div className="mt-3 flex gap-1 rounded-full bg-mist p-1 text-sm font-semibold" role="group" aria-label="Vista de los movimientos">
        {([["Lista", false], ["Por categoría", true]] as const).map(([label, byCategory]) => (
          <button key={label} type="button" aria-pressed={view.byCategory === byCategory} onClick={() => change({ byCategory })}
            className={`flex-1 rounded-full py-1.5 ${view.byCategory === byCategory ? "bg-card-solid shadow-card" : "text-muted"}`}>
            {label}
          </button>
        ))}
      </div>
          </>
        ) },
        { node: (
          <>
      <input className={`${fieldClass} mt-2`} type="search" aria-label="Buscar comercio" placeholder="Buscar comercio" value={query}
        onChange={(e) => setQuery(e.target.value)} onFocus={() => setFocused(true)} onBlur={rememberSearch} />
      {focused && query === "" ? (
        // onMouseDown evita que el campo pierda el foco antes de registrar el toque.
        <div className="mt-2 flex flex-wrap gap-2" onMouseDown={(e) => e.preventDefault()}>
          {history.map((h) => (
            <span key={`h-${h}`} className="flex items-center rounded-full border border-line bg-card text-sm font-semibold">
              <button type="button" className="min-h-9 max-w-[12rem] truncate pl-3" onClick={() => setQuery(h)}>{h}</button>
              <button type="button" aria-label={`Quitar ${h} del historial`} className="grid size-9 place-items-center text-muted"
                onClick={() => updateHistory(removeHistory(history, h))}>
                <Glyph d="M6 6l12 12M18 6 6 18" className="size-3.5" />
              </button>
            </span>
          ))}
          {ideas.filter((i) => !history.some((h) => h.toLowerCase() === i.toLowerCase())).map((idea) => (
            <button key={`i-${idea}`} type="button" onClick={() => setQuery(idea)}
              className="min-h-9 max-w-[12rem] truncate rounded-full border border-line px-3 text-sm text-muted">{idea}</button>
          ))}
        </div>
      ) : null}
          </>
        ) },
      ]} />

      <div className="mt-3 flex flex-col gap-2">
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        {monthItems === null ? <p className="text-muted">Cargando…</p> : null}
        {monthItems !== null && !error && items.length === 0 ? (
          <Card>
            <p className="font-semibold">Sin gastos este mes</p>
            <p className="text-muted">Registra un gasto con el botón +.</p>
          </Card>
        ) : null}

        {view.byCategory
          ? spendingByCategory(items, finance.categories).map((slice) => (
              <Card key={slice.label} className="!p-4">
                <div className="mb-2 flex justify-between gap-3 font-semibold">
                  <span>{slice.label}</span>
                  <span>{mxn(slice.total)} · {Math.round(slice.pct)}%</span>
                </div>
                <Bar pct={slice.pct} />
              </Card>
            ))
          : items.map((t, i) => (
              <div key={t.id}>
                {view.sort === "date" && items[i - 1]?.occurred_at !== t.occurred_at ? (
                  <h2 className="flex justify-between px-1 pb-1.5 pt-2 text-xs font-bold tracking-[0.08em] text-muted">
                    <span>{dayHeading(t.occurred_at)}</span>
                    {totals[t.occurred_at] !== undefined ? <span>{mxn(totals[t.occurred_at])}</span> : null}
                  </h2>
                ) : null}
                {row(t)}
              </div>
            ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button onClick={suggestCategories} disabled={suggesting} className={`${pill(false)} disabled:opacity-50`}>
          {suggesting ? "Categorizando…" : "Categorizar los que faltan"}
        </button>
        {notice ? <span className="text-sm text-muted">{notice}</span> : null}
      </div>
    </div>
  );
}
