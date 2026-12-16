"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Card, fieldClass, primaryButton } from "@/components/ui";
import { cardAccent, cardLabel } from "@/lib/cards";
import { todayIso } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import {
  categoryEmoji, mostUsedIds, suggestForMerchant, suggestedCategoryIds, SUGGESTION_LOOKBACK_DAYS, TOP_SUGGESTIONS,
  validateDraft, type Draft, type DraftField,
} from "@/lib/transactions";

const emptyDraft = (): Draft => ({
  merchant: "", amountText: "", date: todayIso(), cardId: null, categoryId: null,
  mode: "contado", installmentsText: "", installmentNumberText: "", notes: "",
});

const SAVE_FAILED = "No se pudo guardar. Revisa tu conexión e intenta otra vez.";
const chip = (on: boolean) => `rounded-2xl border bg-card px-3 py-2.5 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line"}`;
const label = "mb-2 mt-5 text-xs font-bold tracking-[0.08em] text-muted";

export default function GastoPage() {
  return (
    <Suspense>
      <ById />
    </Suspense>
  );
}

// Pasar de editar a «+ Gasto» no desmonta la página: la llave evita guardar un duplicado con los datos anteriores.
function ById() {
  const id = useSearchParams().get("id");
  return <Gasto key={id ?? "new"} id={id} />;
}

function Gasto({ id }: { id: string | null }) {
  const router = useRouter();
  const { finance, uid, reload } = useFinance();

  const own = finance.txs.filter((t) => t.owner_id === uid);
  const since = new Date(Date.now() - SUGGESTION_LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const history = own.filter((t) => t.occurred_at >= since);
  const cards = finance.cards.filter((c) => c.owner_id === uid);
  const usable = cards.filter((c) => !c.frozen).map((c) => c.id);
  const topCards = [...new Set([...mostUsedIds(history.map((t) => t.card_id)).filter((c) => usable.includes(c)), ...usable])]
    .slice(0, TOP_SUGGESTIONS);
  const topCategories = suggestedCategoryIds(history.map((t) => t.category_id), finance.categories);

  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Partial<Record<DraftField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [readOnly, setReadOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [allCategories, setAllCategories] = useState(false);
  const [allCards, setAllCards] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("transactions")
      .select("owner_id,card_id,category_id,merchant,amount,occurred_at,payment_mode,installments,installment_number,notes")
      .eq("id", id)
      .maybeSingle()
      .then(({ data, error }) => {
        setLoading(false);
        if (error || !data) {
          setReadOnly(true);
          return setMessage("No se encontró el gasto");
        }
        if (data.owner_id !== uid) {
          setReadOnly(true);
          setMessage("Solo puedes editar tus propios gastos");
        }
        setDraft({
          merchant: data.merchant,
          amountText: Number(data.amount).toFixed(2),
          date: data.occurred_at,
          cardId: data.card_id,
          categoryId: data.category_id,
          mode: data.payment_mode,
          installmentsText: data.installments?.toString() ?? "",
          installmentNumberText: data.installment_number?.toString() ?? "",
          notes: data.notes ?? "",
        });
      });
  }, [id, uid]);

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
  };

  // Al escribir un comercio conocido se completa solo lo que esté vacío.
  function setMerchant(merchant: string) {
    const hit = id ? undefined : suggestForMerchant(merchant, history);
    const category = !draft.categoryId ? finance.categories.find((c) => c.id === hit?.category_id) : undefined;
    const card = !draft.cardId ? cards.find((c) => c.id === hit?.card_id && !c.frozen) : undefined;
    set({ merchant, categoryId: category?.id ?? draft.categoryId, cardId: card?.id ?? draft.cardId });
    if (category || card) {
      const parts = [category && `categoría ${category.name}`, card && `tarjeta ${cardLabel(card)}`].filter(Boolean);
      setNote(`Completé ${parts.join(" y ")} como en tu último gasto en ${hit!.merchant}. Cámbialas si no aplica.`);
    } else setNote(null);
  }

  const done = () => {
    reload();
    router.push("/gastos");
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    const result = validateDraft(draft);
    if (!result.ok) return setErrors(result.errors);
    setBusy(true);
    setMessage(null);
    const household_id = finance.members.find((m) => m.user_id === uid)!.household_id;
    // .select() confirma que la fila se escribió: si RLS o un borrado en otro equipo la dejan fuera, no hay error.
    const { data, error } = id
      ? await supabase.from("transactions").update(result.value).eq("id", id).select("id")
      : await supabase.from("transactions").insert({ ...result.value, household_id, owner_id: uid }).select("id");
    setBusy(false);
    if (error || !data?.length) return setMessage(SAVE_FAILED);
    done();
  }

  async function remove() {
    if (!id || !window.confirm(`¿Eliminar gasto? ${draft.merchant}`)) return;
    setBusy(true);
    const { data, error } = await supabase.from("transactions").delete().eq("id", id).select("id");
    setBusy(false);
    if (error || !data?.length) return setMessage("No se pudo eliminar. Intenta otra vez.");
    done();
  }

  if (loading) return <p className="text-muted">Cargando…</p>;

  const shownCategories = allCategories
    ? finance.categories
    : finance.categories.filter((c) => topCategories.includes(c.id) || c.id === draft.categoryId);
  const shownCards = allCards ? cards : cards.filter((c) => topCards.includes(c.id) || c.id === draft.cardId);
  const problem = (field: DraftField) =>
    errors[field] ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors[field]}</p> : null;

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/gastos"))} className="py-2 font-semibold text-accent">Cancelar</button>
        <h1 className="text-lg font-bold">{id ? "Editar gasto" : "Nuevo gasto"}</h1>
        <span className="w-16" />
      </div>
      {message ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{message}</p> : null}

      <fieldset disabled={readOnly || busy} className="min-w-0">
        <Card className="text-center">
          <label className="text-sm text-muted" htmlFor="amount">Monto</label>
          <div className="flex items-center justify-center gap-1 text-4xl font-bold">
            <span className="text-muted">$</span>
            <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={draft.amountText}
              onChange={(e) => set({ amountText: e.target.value })} className="max-w-full bg-transparent text-center outline-none"
              style={{ width: `${Math.max(4, draft.amountText.length) + 0.5}ch` }} />
          </div>
          {problem("amount")}
        </Card>

        <p className={label}>CONCEPTO</p>
        <input className={fieldClass} aria-label="Comercio" placeholder="Comercio" value={draft.merchant}
          onChange={(e) => setMerchant(e.target.value)} />
        {problem("merchant")}
        {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}

        <p className={label}>FECHA</p>
        <input className={`${fieldClass} min-w-0 appearance-none`} type="date" aria-label="Fecha" value={draft.date}
          onChange={(e) => set({ date: e.target.value })} />
        {problem("date")}

        <p className={label}>CATEGORÍA</p>
        <div className="grid grid-cols-3 gap-2">
          {shownCategories.map((c) => (
            <button type="button" key={c.id} aria-pressed={draft.categoryId === c.id}
              onClick={() => set({ categoryId: draft.categoryId === c.id ? null : c.id })} className={chip(draft.categoryId === c.id)}>
              <span aria-hidden className="block text-xl">{categoryEmoji(c.icon)}</span>
              {c.name}
            </button>
          ))}
        </div>
        {finance.categories.length > shownCategories.length ? (
          <button type="button" onClick={() => setAllCategories(true)} className="mt-2 py-1 text-sm font-semibold text-accent">Ver todas</button>
        ) : null}

        <p className={label}>PAGAR CON</p>
        {cards.length === 0 ? <p className="text-sm text-muted">Aún no tienes tarjetas. <Link href="/tarjeta" className="font-semibold text-accent">Agregar una</Link></p> : null}
        <div className="grid grid-cols-2 gap-2">
          {shownCards.map((c) => (
            <button type="button" key={c.id} aria-pressed={draft.cardId === c.id} disabled={c.frozen && draft.cardId !== c.id}
              onClick={() => set({ cardId: c.id })} className={`${chip(draft.cardId === c.id)} text-left disabled:opacity-40`}>
              <span aria-hidden className="mb-1 block h-1.5 w-8 rounded-full" style={{ background: cardAccent(c) }} />
              {cardLabel(c)}
              {c.frozen ? " · congelada" : ""}
            </button>
          ))}
        </div>
        {cards.length > shownCards.length ? (
          <button type="button" onClick={() => setAllCards(true)} className="mt-2 py-1 text-sm font-semibold text-accent">
            +{cards.length - shownCards.length} tarjetas
          </button>
        ) : null}
        {problem("card")}

        <p className={label}>FORMA DE PAGO</p>
        <div className="grid grid-cols-2 gap-2">
          {(["contado", "msi"] as const).map((mode) => (
            <button type="button" key={mode} aria-pressed={draft.mode === mode} onClick={() => set({ mode })} className={chip(draft.mode === mode)}>
              {mode === "contado" ? "Contado" : "A meses"}
            </button>
          ))}
        </div>
        {draft.mode === "msi" ? (
          <>
            <input className={`${fieldClass} mt-2`} inputMode="numeric" aria-label="Número de mensualidades"
              placeholder="Número de mensualidades (ej. 12)" value={draft.installmentsText}
              onChange={(e) => set({ installmentsText: e.target.value })} />
            {problem("installments")}
            <input className={`${fieldClass} mt-2`} inputMode="numeric" aria-label="¿En qué mensualidad va?"
              placeholder="¿En cuál va? Vacío = 1; 0 = corte siguiente" value={draft.installmentNumberText}
              onChange={(e) => set({ installmentNumberText: e.target.value })} />
            {problem("installmentNumber")}
          </>
        ) : null}

        <p className={label}>NOTAS (OPCIONAL)</p>
        <textarea className={fieldClass} rows={2} aria-label="Notas" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />

        {id ? null : (
          <>
            <p id="ticket" className={label}>FOTO DEL TICKET</p>
            {/* Sin «capture»: así iPhone ofrece cámara, fototeca o archivos. */}
            <input type="file" accept="image/*" aria-label="Foto del ticket" className="w-full text-sm text-muted"
              onChange={(e) => setPhoto(e.target.files?.[0] ? URL.createObjectURL(e.target.files[0]) : null)} />
            <p className="mt-1 text-sm text-muted">Para copiar los datos a la vista. No se guarda ni se sube.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="Ticket" className="mt-2 max-h-96 w-full rounded-2xl object-contain" /> : null}
          </>
        )}

        {readOnly ? null : (
          <button type="submit" className={`${primaryButton} mt-6 w-full`}>{busy ? "Guardando…" : "Guardar gasto"}</button>
        )}
        {id && !readOnly ? (
          <button type="button" onClick={remove} className="mt-3 w-full py-3 font-semibold text-red-600 dark:text-red-400">Eliminar gasto</button>
        ) : null}
      </fieldset>
    </form>
  );
}
