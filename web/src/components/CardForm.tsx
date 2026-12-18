"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useFinance } from "@/components/Shell";
import { fieldClass, primaryButton } from "@/components/ui";
import { CardVisual } from "@/components/WalletStack";
import { CARD_BRANDS, CARD_COLORS, validateCard, type CardDraft, type CardField } from "@/lib/card";
import { supabase } from "@/lib/supabase";

const chip = (on: boolean) => `rounded-2xl border bg-card px-3 py-2.5 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line"}`;
const pill = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold ${on ? "border-2 border-accent bg-card" : "border-line bg-card"}`;
const label = "mb-2 mt-5 text-xs font-bold tracking-[0.08em] text-muted";

export function CardForm({ id, onDone }: { id: string | null; onDone?: () => void }) {
  const router = useRouter();
  const { finance, uid, reload } = useFinance();
  // Solo se editan las tarjetas propias.
  const card = id ? finance.cards.find((c) => c.id === id && c.owner_id === uid) : undefined;
  const debit = card?.kind === "debit";

  const [draft, setDraft] = useState<CardDraft>(() => ({
    kind: card?.kind ?? "credit",
    brand: card?.brand ?? null,
    name: card?.name ?? "",
    bank: card?.bank ?? "",
    last4: card?.last4 ?? "",
    limitText: card && !debit ? String(card.credit_limit) : "",
    cutoffText: card && !debit ? String(card.cutoff_day) : "",
    dueText: card && !debit ? String(card.due_day) : "",
    budgetText: card?.monthly_budget?.toString() ?? "",
    color: card?.color ?? null,
    hasCashback: card?.has_cashback ?? false,
  }));
  const [errors, setErrors] = useState<Partial<Record<CardField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<CardDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
  };

  async function write(values: object) {
    setBusy(true);
    setMessage(null);
    const household_id = finance.members.find((m) => m.user_id === uid)!.household_id;
    const { data, error } = card
      ? await supabase.from("cards").update(values).eq("id", card.id).select("id")
      : await supabase.from("cards").insert({ ...values, household_id, owner_id: uid }).select("id");
    setBusy(false);
    if (error || !data?.length) return setMessage("No se pudo guardar. Revisa tu conexión e intenta otra vez.");
    reload();
    if (onDone) return onDone();
    router.push("/tarjetas");
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const result = validateCard(draft);
    if (!result.ok) return setErrors(result.errors);
    write(result.value);
  }

  if (id && !card) return <p className="text-muted">No se encontró la tarjeta, o no es tuya.</p>;

  const problem = (field: CardField) =>
    errors[field] ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors[field]}</p> : null;
  const text = (field: CardField, key: "name" | "bank" | "last4" | "limitText" | "cutoffText" | "dueText" | "budgetText",
    title: string, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label className="mt-3 block text-sm font-semibold">
      {title}
      <input {...props} className={`${fieldClass} mt-1 min-w-0`} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />
      {problem(field)}
    </label>
  );

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-md">
      {onDone ? null : (
        <div className="mb-4 flex items-center justify-between">
          <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/tarjetas"))}
            className="py-2 font-semibold text-accent">Cancelar</button>
          <h1 className="text-lg font-bold">{card ? "Editar tarjeta" : "Nueva tarjeta"}</h1>
          <span className="w-16" />
        </div>
      )}
      {message ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{message}</p> : null}

      <fieldset disabled={busy} className="min-w-0">
        <CardVisual card={{
          id: card?.id ?? "nueva", name: draft.name.trim() || "Mi tarjeta", bank: draft.bank, last4: draft.last4.padEnd(4, "•").slice(0, 4),
          color: draft.color, brand: draft.brand, kind: draft.kind, frozen: card?.frozen ?? false,
        }} />

        <div role="group" aria-label="Tipo" className="mt-4 grid grid-cols-2 rounded-full border border-line bg-card p-1">
          {(["credit", "debit"] as const).map((kind) => (
            <button type="button" key={kind} aria-pressed={draft.kind === kind} onClick={() => set({ kind })}
              className={`min-h-10 rounded-full text-sm font-semibold ${draft.kind === kind ? "bg-accent text-on-accent" : "text-muted"}`}>
              {kind === "credit" ? "Crédito" : "Débito"}
            </button>
          ))}
        </div>

        <p className={label}>MARCA</p>
        <div className="flex flex-wrap gap-2">
          {CARD_BRANDS.map(([value, name]) => (
            <button type="button" key={value} aria-pressed={draft.brand === value}
              onClick={() => set({ brand: draft.brand === value ? null : value })} className={pill(draft.brand === value)}>
              {name}
            </button>
          ))}
        </div>

        {text("name", "name", "Apodo", { placeholder: "Ej. BBVA Azul" })}
        {text("bank", "bank", "Banco", { placeholder: "Ej. BBVA" })}
        {text("last4", "last4", "Últimos 4", { placeholder: "1234", inputMode: "numeric", maxLength: 4, autoComplete: "off" })}
        <p className="mt-1 text-sm text-muted">Solo guardamos apodo y últimos 4 dígitos.</p>
        {draft.kind === "credit" ? (
          <>
            {text("limit", "limitText", "Límite de crédito", { placeholder: "30000", inputMode: "decimal" })}
            <div className="grid grid-cols-2 gap-2">
              {text("cutoff", "cutoffText", "Día de corte", { placeholder: "1-31", inputMode: "numeric", maxLength: 2 })}
              {text("due", "dueText", "Día de pago", { placeholder: "1-31", inputMode: "numeric", maxLength: 2 })}
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">No tiene corte, pago ni límite.</p>
        )}
        {text("budget", "budgetText", "Presupuesto mensual", { placeholder: "Opcional", inputMode: "decimal" })}
        <label className="mt-4 flex items-center justify-between font-semibold">
          Da cashback
          <input type="checkbox" className="size-6 accent-[var(--accent)]" checked={draft.hasCashback}
            onChange={(e) => set({ hasCashback: e.target.checked })} />
        </label>

        <p className={label}>COLOR</p>
        <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
          {[null, ...CARD_COLORS].map((hex) => {
            const on = (draft.color?.toUpperCase() ?? null) === hex;
            return (
              <button type="button" key={hex ?? "auto"} role="radio" aria-checked={on} aria-label={hex ? `Color ${hex}` : "Color automático"}
                onClick={() => set({ color: hex })} style={hex ? { background: hex } : undefined}
                className={`grid size-11 place-items-center rounded-full text-xs font-bold ${on ? "border-4 border-ink" : "border border-line"}`}>
                {hex ? null : "A"}
              </button>
            );
          })}
        </div>

        <div className="sticky bottom-4 z-10 mt-6">
        <button type="submit" className={`${primaryButton} w-full shadow-card`}>
          {busy ? "Guardando…" : card ? "Guardar cambios" : "Guardar tarjeta"}
        </button>
        </div>
        {card ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => write({ frozen: !card.frozen })} className={chip(false)}>
              {card.frozen ? "Descongelar" : "Congelar"}
            </button>
            <button type="button" className={`${chip(false)} text-red-600 dark:text-red-400`}
              onClick={() => { if (window.confirm(`¿Archivar ${card.name}? Puedes restaurarla desde Tarjetas.`)) write({ archived: true }); }}>
              Archivar tarjeta
            </button>
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}
