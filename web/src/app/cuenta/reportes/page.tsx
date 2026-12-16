"use client";

import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { Card, PageTitle } from "@/components/ui";
import { dayLabel, mxn, todayIso } from "@/lib/format";
import { changeLabel, monthToDateRanges, trendRows, type Range, type TrendRow } from "@/lib/reports";
import { supabase } from "@/lib/supabase";
import { spendingBy, spendingByCategory } from "@/lib/transactions";

interface Row { amount: number; status: string; card_id: string | null; category_id: string | null }
interface Data { current: Row[]; previous: Row[]; cards: { id: string; name: string }[] }

export default function Reportes() {
  const { finance, solo } = useFinance();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ranges] = useState(() => monthToDateRanges(todayIso()));

  useEffect(() => {
    const fetchRange = (r: Range) =>
      supabase.from("transactions").select("amount,status,card_id,category_id").gte("occurred_at", r.from).lte("occurred_at", r.to);
    // Todas las tarjetas, también las archivadas: su gasto sigue contando con su nombre.
    Promise.all([fetchRange(ranges.current), fetchRange(ranges.previous), supabase.from("cards").select("id,name")]).then(
      ([current, previous, cards]) => {
        if (current.error || previous.error || cards.error) return setError("No se pudo cargar el reporte.");
        setData({ current: current.data as Row[], previous: previous.data as Row[], cards: cards.data });
      },
    );
  }, [ranges]);

  const span = (r: Range) => `${dayLabel(r.from)} al ${dayLabel(r.to)}`;
  const total = (rows: Row[]) => rows.filter((t) => t.status === "confirmed").reduce((sum, t) => sum + t.amount, 0);

  function trends(d: Data): { title: string; rows: TrendRow[] }[] {
    const names = new Map(d.cards.map((c) => [c.id, c.name]));
    const byCard = (rows: Row[]) => spendingBy(rows, (t) => names.get(t.card_id ?? "") ?? "Sin tarjeta");
    return [
      { title: "Total", rows: [{ label: solo ? "Tu gasto" : "Gasto del hogar", current: total(d.current), previous: total(d.previous) }] },
      {
        title: "Por categoría",
        rows: trendRows(spendingByCategory(d.current, finance.categories), spendingByCategory(d.previous, finance.categories)),
      },
      { title: "Por tarjeta", rows: trendRows(byCard(d.current), byCard(d.previous)) },
    ];
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Reportes" back={{ href: "/cuenta", label: "Cuenta" }}
        subtitle={`Del ${span(ranges.current)} contra del ${span(ranges.previous)}. ${solo ? "Tu gasto" : "Gasto de los dos"}, compras confirmadas (sin mensualidades).`} />
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {!data && !error ? <p className="text-muted">Cargando…</p> : null}
      <div className="flex flex-col gap-3">
        {data
          ? trends(data).map((block) => (
              <Card key={block.title} className="!p-4">
                <h2 className="mb-2 font-bold">{block.title}</h2>
                {block.rows.length === 0 ? <p className="text-sm text-muted">Sin gastos en estos periodos.</p> : null}
                {block.rows.map((row) => (
                  <div key={row.label} className="flex justify-between gap-3 py-1.5">
                    <span className="min-w-0 break-words">{row.label}</span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold">
                        {mxn(row.current)} <span className="text-sm text-muted">{changeLabel(row)}</span>
                      </span>
                      <span className="block text-sm text-muted">antes {mxn(row.previous)}</span>
                    </span>
                  </div>
                ))}
              </Card>
            ))
          : null}
      </div>
    </div>
  );
}
