"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFinance } from "@/components/Shell";
import { WalletStack } from "@/components/WalletStack";
import { Bar, Card, EditLabel, Glyph } from "@/components/ui";
import { daysUntilCut } from "@/lib/card";
import type { Card as CardRow } from "@/lib/data";
import { mxn, todayIso } from "@/lib/format";
import { debtTotal } from "@/lib/plan";
import { supabase } from "@/lib/supabase";

const cut = (days: number) => (days === 0 ? "Corte hoy" : days === 1 ? "Corte mañana" : `Corte en ${days} días`);
const panelButton = "flex h-11 flex-1 items-center justify-center rounded-[14px] border border-line bg-card text-[13px] font-semibold";

/** Importe con los centavos más chicos, como en Android. */
function Amount({ value }: { value: number }) {
  const [whole, cents] = mxn(value).split(".");
  return <p className="mb-3 mt-1 text-[28px] font-extrabold tracking-[-0.03em]">{whole}<span className="text-[17px]">.{cents}</span></p>;
}

/** Resumen de la tarjeta al frente: saldo, corte, uso del límite y accesos (Pagar, Detalle, Editar). */
function SummaryPanel({ card, debt, mine, canPay }: { card: CardRow; debt: number; mine: boolean; canPay: boolean }) {
  const fraction = card.credit_limit > 0 ? Math.min(debt / card.credit_limit, 1) : 0;
  return (
    <Card className="!px-[18px] !py-4">
      {card.kind === "debit" ? (
        <>
          <p className="text-[15px] font-bold">Tarjeta de débito</p>
          <p className="mt-0.5 text-xs text-muted">No tiene corte, pago ni límite. Sus compras aparecen en Detalle.</p>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-muted">Saldo actual</span>
            <span className="rounded-full bg-[color-mix(in_srgb,#f59e0b_18%,transparent)] px-2.5 py-1 text-xs font-bold text-[#f59e0b]">
              {cut(daysUntilCut(todayIso(), card.cutoff_day))}
            </span>
          </div>
          <Amount value={debt} />
          <Bar pct={fraction * 100} />
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{Math.round(fraction * 100)}% de tu límite</span>
            <span>Límite {mxn(card.credit_limit)}</span>
          </div>
        </>
      )}
      <div className="mt-3.5 flex gap-2.5">
        {mine && canPay ? <Link href={`/pagar?card=${card.id}`} className="flex h-11 flex-1 items-center justify-center rounded-[14px] text-[13px] font-bold text-on-accent [background:var(--accent-grad)]">Pagar</Link> : null}
        <Link href={`/detalle?card=${card.id}`} className={panelButton}>Detalle</Link>
        {mine ? <Link href={`/tarjeta?id=${card.id}`} className={`${panelButton} gap-1.5`}><EditLabel /></Link> : null}
      </div>
    </Card>
  );
}

export default function Tarjetas() {
  const { finance, uid, scope, reload } = useFinance();
  const mineCards = finance.cards.filter((c) => c.owner_id === uid);
  const partnerCards = scope === "both" ? finance.cards.filter((c) => c.owner_id !== uid) : [];
  const ownerName = (id: string) => finance.members.find((m) => m.user_id === id)?.display_name ?? "tu pareja";

  const [picked, setPicked] = useState<Record<string, string>>({});
  const [archived, setArchived] = useState<{ id: string; name: string; bank: string; last4: string }[]>([]);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("cards").select("id,name,bank,last4").eq("archived", true).eq("owner_id", uid)
      .then(({ data }) => setArchived(data ?? []));
  }, [uid, finance]);

  async function restore(id: string) {
    setRestoreError(null);
    const { data, error } = await supabase.from("cards").update({ archived: false }).eq("id", id).select("id");
    if (error || !data?.length) return setRestoreError("No se pudo restaurar. Revisa tu conexión e intenta otra vez.");
    reload();
  }

  const group = (label: string, cards: CardRow[], mine: boolean) => {
    if (cards.length === 0) return null;
    const current = cards.find((c) => c.id === picked[label]) ?? cards[0];
    return (
      <section key={label} className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-muted">{label}</h2>
        <WalletStack cards={cards} selectedId={current.id} onSelect={(id) => setPicked((p) => ({ ...p, [label]: id }))} />
        <div className="mt-3">
          <SummaryPanel card={current} debt={debtTotal(finance.estimates[current.id], finance.payStatus[current.id])} mine={mine} canPay={Boolean(finance.payStatus[current.id])} />
        </div>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-md">
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-[clamp(32px,7vw,48px)] font-bold leading-none tracking-[-0.05em]">Tarjetas</h1>
        <div className="flex gap-3">
          <Link href="/estado" aria-label="Importar estado de cuenta (PDF)" title="Importar estado de cuenta (PDF)" className="grid size-11 place-items-center rounded-full border border-line bg-card text-[#3DD6D0]">
            <Glyph d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 17v-6M9.5 13.5 12 11l2.5 2.5" className="size-6" />
          </Link>
          <Link href="/tarjeta" aria-label="Agregar tarjeta" className="grid size-11 place-items-center rounded-full border border-line bg-card">
            <Glyph d="M12 5v14M5 12h14" className="size-6" />
          </Link>
        </div>
      </header>

      {mineCards.length === 0 && partnerCards.length === 0 ? (
        <p className="mt-6 text-muted">Sin tarjetas. Agrega tus tarjetas de crédito con el botón +.</p>
      ) : null}
      {group("Mis tarjetas", mineCards, true)}
      {partnerCards.length > 0 ? group(`Tarjetas de ${ownerName(partnerCards[0].owner_id)}`, partnerCards, false) : null}

      <h2 className="mb-2 mt-8 text-sm font-semibold text-muted">Archivadas ({archived.length})</h2>
      {restoreError ? <p className="mb-2 text-sm text-red-600 dark:text-red-400">{restoreError}</p> : null}
      {archived.length === 0 ? <p className="text-sm text-muted">Ninguna por ahora. Las tarjetas que archives aparecerán aquí para restaurarlas.</p> : null}
      {archived.map((c) => (
        <Card key={c.id} className="mb-2 flex items-center justify-between gap-3 !p-3">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{c.name}</span>
            <span className="block text-xs text-muted">{c.bank} •••• {c.last4} · conserva sus gastos</span>
          </span>
          <button onClick={() => restore(c.id)} className="shrink-0 py-2 font-semibold text-accent">Restaurar</button>
        </Card>
      ))}
    </div>
  );
}
