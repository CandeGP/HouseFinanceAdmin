"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Glyph, fieldClass, primaryButton } from "@/components/ui";
import { DatePickerField } from "@/components/DatePickerField";
import { inkFor } from "@/lib/card";
import { cardAccent, cardLabel } from "@/lib/cards";
import { todayIso } from "@/lib/format";
import { queueExpense } from "@/lib/offline";
import { EVIDENCE_TYPES, evidencePath, MAX_EVIDENCE_BYTES } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import {
  categoryEmoji, mostUsedIds, suggestForMerchant, suggestedCategoryIds, SUGGESTION_LOOKBACK_DAYS, TOP_SUGGESTIONS,
  validateDraft, type Draft, type DraftField,
} from "@/lib/transactions";

const emptyDraft = (): Draft => ({
  merchant: "", amountText: "", date: todayIso(), cardId: null, categoryId: null,
  mode: "contado", installmentsText: "", installmentNumberText: "", notes: "",
});

const EVIDENCE_BUCKET = "evidence";
const SIGNED_SECONDS = 300;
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
  const [sheet, setSheet] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saved, setSaved] = useState<{ path: string; url: string | null } | null>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  // «Escanear ticket» del menú del «+» llega con #ticket: se ofrece de entrada cámara o galería.
  useEffect(() => { if (!id && window.location.hash === "#ticket") setSheet(true); }, [id]);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("transactions")
      .select("owner_id,card_id,category_id,merchant,amount,occurred_at,payment_mode,installments,installment_number,notes,evidence_path")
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
        if (data.evidence_path) {
          supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(data.evidence_path, SIGNED_SECONDS)
            .then(({ data: signed }) => setSaved({ path: data.evidence_path, url: signed?.signedUrl ?? null }));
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
    if (file && !navigator.onLine) {
      setBusy(false);
      return setMessage("Sin conexión: la foto no se puede subir. Quítala o espera a tener red.");
    }
    let uploaded: string | null = null;
    if (file) {
      const path = file.size <= MAX_EVIDENCE_BYTES && EVIDENCE_TYPES[file.type] ? evidencePath(household_id, uid, crypto.randomUUID(), file.type) : null;
      if (!path) {
        setBusy(false);
        return setMessage("La foto debe ser JPG, PNG o WebP de hasta 10 MB.");
      }
      const up = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) {
        setBusy(false);
        return setMessage(SAVE_FAILED);
      }
      uploaded = path;
    }
    const withPhoto: { evidence_path?: string } = uploaded ? { evidence_path: uploaded } : {};
    // El id se fija aquí para que reenviar un gasto de la cola nunca lo duplique.
    const row = { ...result.value, ...withPhoto, id: crypto.randomUUID(), household_id, owner_id: uid };
    const { data, error } = id
      ? await supabase.from("transactions").update({ ...result.value, ...withPhoto }).eq("id", id).select("id")
      : await supabase.from("transactions").insert(row).select("id");
    setBusy(false);
    if (uploaded && (error || !data?.length)) await supabase.storage.from(EVIDENCE_BUCKET).remove([uploaded]);
    if (uploaded && saved && !error && data?.length) await supabase.storage.from(EVIDENCE_BUCKET).remove([saved.path]);
    if (!id && error && !navigator.onLine) {
      if (!queueExpense(row)) return setMessage(SAVE_FAILED);
      return done(); // el aviso "por enviar" del Shell queda visible hasta que vuelva la conexión
    }
    if (error || !data?.length) return setMessage(SAVE_FAILED);
    done();
  }

  async function remove() {
    if (!id || !window.confirm(`¿Eliminar gasto? ${draft.merchant}`)) return;
    setBusy(true);
    const { data, error } = await supabase.from("transactions").delete().eq("id", id).select("id");
    setBusy(false);
    if (error || !data?.length) return setMessage("No se pudo eliminar. Intenta otra vez.");
    if (saved) await supabase.storage.from(EVIDENCE_BUCKET).remove([saved.path]);
    done();
  }

  if (loading) return <p className="text-muted">Cargando…</p>;

  const shownCategories = allCategories
    ? finance.categories
    : finance.categories.filter((c) => topCategories.includes(c.id) || c.id === draft.categoryId);
  // Todas las tarjetas en un carrusel, con las más usadas primero.
  const orderedCards = [...cards].sort((a, b) => {
    const rank = (id: string) => (topCards.includes(id) ? topCards.indexOf(id) : topCards.length);
    return rank(a.id) - rank(b.id);
  });
  const problem = (field: DraftField) =>
    errors[field] ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors[field]}</p> : null;
  const pickPhoto = (picked: File | null) => {
    setFile(picked);
    setPhoto(picked ? URL.createObjectURL(picked) : null);
    setSheet(false);
  };
  const pill = (on: boolean) => `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${on ? "border-2 border-accent bg-card" : "border-line bg-card"}`;
  const hasPhoto = Boolean(photo || saved?.url);

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-md">
      <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/gastos"))} className="min-h-11 justify-self-start font-semibold text-accent">Cancelar</button>
        <h1 className="text-lg font-bold">{id ? "Editar gasto" : "Nuevo gasto"}</h1>
        {readOnly ? <span /> : (
          <button type="button" aria-label="Foto del ticket" onClick={() => setSheet(true)} className="grid size-11 place-items-center justify-self-end text-[#3DD6D0]">
            <Glyph d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" className="size-7" />
          </button>
        )}
      </div>
      {message ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{message}</p> : null}

      <fieldset disabled={readOnly || busy} className="min-w-0">
        <div className="mt-4 text-center">
          <label className="text-sm text-muted" htmlFor="amount">Monto</label>
          <div className="mt-2 flex items-end justify-center gap-3">
            <span className="pb-1 text-5xl font-semibold text-muted">$</span>
            <div>
              <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={draft.amountText}
                onChange={(e) => set({ amountText: e.target.value })} className="max-w-full bg-transparent text-center text-6xl font-bold tracking-[-0.04em] outline-none placeholder:text-muted/50"
                style={{ width: `${Math.max(4, draft.amountText.length) + 0.5}ch` }} />
              <span aria-hidden className="mt-1 block h-[3px] rounded-full [background:var(--accent-grad)]" />
            </div>
          </div>
          {problem("amount")}
        </div>

        <div className="mt-6 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
          <label className="flex h-[52px] items-center justify-between gap-3 px-4">
            <span className="font-semibold">Concepto</span>
            <input className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-muted" aria-label="Comercio" placeholder="Comercio"
              value={draft.merchant} onChange={(e) => setMerchant(e.target.value)} />
          </label>
          <DatePickerField bare value={draft.date} max={todayIso()} onChange={(date) => set({ date })} />
        </div>
        {problem("merchant")}
        {problem("date")}
        {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}

        <p className={label}>CATEGORÍA</p>
        <div className="flex flex-wrap gap-2">
          {shownCategories.map((c) => (
            <button type="button" key={c.id} aria-pressed={draft.categoryId === c.id}
              onClick={() => set({ categoryId: draft.categoryId === c.id ? null : c.id })} className={pill(draft.categoryId === c.id)}>
              <span aria-hidden>{categoryEmoji(c.icon)}</span>{c.name}
            </button>
          ))}
          {finance.categories.length > shownCategories.length ? (
            <button type="button" onClick={() => setAllCategories(true)} className={pill(false)}>Ver todas</button>
          ) : null}
        </div>

        <p className={label}>PAGAR CON</p>
        {cards.length === 0 ? <p className="text-sm text-muted">Aún no tienes tarjetas. <Link href="/tarjeta" className="font-semibold text-accent">Agregar una</Link></p> : null}
        <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
          {orderedCards.map((c) => {
            const base = cardAccent(c);
            const on = draft.cardId === c.id;
            return (
              <button type="button" key={c.id} aria-pressed={on} aria-label={`${cardLabel(c)}${c.frozen ? ", congelada" : ""}`} disabled={c.frozen && !on}
                onClick={() => set({ cardId: c.id })}
                className={`flex h-[92px] w-[132px] shrink-0 flex-col justify-between rounded-[20px] p-3.5 text-left disabled:opacity-40 ${on ? "ring-[3px] ring-white" : ""}`}
                style={{ color: inkFor(base), background: `linear-gradient(135deg, color-mix(in srgb, ${base} 82%, white), color-mix(in srgb, ${base} 82%, black))` }}>
                <span className="truncate text-sm font-bold">{c.name}</span>
                <span className="text-sm font-semibold">{c.frozen ? "Congelada" : `•• ${c.last4}`}</span>
              </button>
            );
          })}
        </div>
        {problem("card")}

        <p className={label}>FORMA DE PAGO</p>
        <div className="flex flex-wrap gap-2">
          {(["contado", "msi"] as const).map((mode) => (
            <button type="button" key={mode} aria-pressed={draft.mode === mode} onClick={() => set({ mode })} className={pill(draft.mode === mode)}>
              {mode === "contado" ? "De contado" : "Meses sin intereses"}
            </button>
          ))}
          {!noteOpen && !draft.notes ? (
            <button type="button" onClick={() => setNoteOpen(true)} className={pill(false)}>
              <Glyph d="M12 5v14M5 12h14" className="size-4" />Agregar nota
            </button>
          ) : null}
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
        {noteOpen || draft.notes ? (
          <textarea className={`${fieldClass} mt-3`} rows={2} aria-label="Notas" placeholder="Nota (opcional)" autoFocus={noteOpen && !draft.notes}
            value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        ) : null}

        {hasPhoto ? (
          <div className="mt-5 flex items-center gap-3 rounded-3xl border border-line bg-card p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo ?? saved?.url ?? ""} alt="Ticket" className="size-16 rounded-2xl object-cover" />
            <span className="flex-1 text-sm"><span className="block font-semibold">Foto del ticket</span><span className="text-muted">La ven los dos en el hogar</span></span>
            {readOnly ? null : <button type="button" className="min-h-11 px-2 text-sm font-semibold text-accent" onClick={() => setSheet(true)}>Cambiar</button>}
            {photo ? <button type="button" className="min-h-11 px-2 text-sm font-semibold text-red-600 dark:text-red-400" onClick={() => pickPhoto(null)}>Quitar</button> : null}
          </div>
        ) : readOnly ? <p className="mt-5 text-sm text-muted">Sin foto.</p> : null}

        {readOnly ? null : (
          <button type="submit" className={`${primaryButton} mt-6 w-full`}>{busy ? "Guardando…" : "Guardar gasto"}</button>
        )}
        {id && !readOnly ? (
          <button type="button" onClick={remove} className="mt-3 w-full py-3 font-semibold text-red-600 dark:text-red-400">Eliminar gasto</button>
        ) : null}
      </fieldset>

      {sheet ? (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => setSheet(false)}>
          <div role="dialog" aria-modal="true" aria-label="Foto del ticket" onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[28px] border border-line bg-card-solid p-5 pb-8">
            <p className="mb-3 text-lg font-bold">Foto del ticket</p>
            <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl px-2 py-2">
              <span className="grid size-11 place-items-center rounded-full bg-mist text-[#3DD6D0]"><Glyph d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" className="size-6" /></span>
              <span><span className="block font-semibold">Tomar foto ahora</span><span className="text-sm text-muted">Abre la cámara</span></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
            </label>
            <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl px-2 py-2">
              <span className="grid size-11 place-items-center rounded-full bg-mist text-accent"><Glyph d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9h.01" className="size-6" /></span>
              <span><span className="block font-semibold">Elegir de la galería</span><span className="text-sm text-muted">Ticket, voucher o captura</span></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
            </label>
            <button type="button" className="mt-2 min-h-11 w-full font-semibold text-accent" onClick={() => setSheet(false)}>Cancelar</button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
