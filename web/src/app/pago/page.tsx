"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useFinance } from "@/components/Shell";
import { Card, fieldClass, primaryButton } from "@/components/ui";
import { DatePickerField } from "@/components/DatePickerField";
import { todayIso } from "@/lib/format";
import {
  distinctPayees, evidencePath, EVIDENCE_TYPES, MAX_EVIDENCE_BYTES, validatePayment,
  type PaymentDraft, type PaymentField,
} from "@/lib/payments";
import { supabase } from "@/lib/supabase";

const BUCKET = "evidence";
const SIGNED_SECONDS = 3600;

const nowTime = () => new Date().toTimeString().slice(0, 5);
const emptyDraft = (): PaymentDraft => ({
  method: "cash", amountText: "", date: todayIso(), time: nowTime(), concept: "",
  counterparty: "", reference: "", categoryId: null, notes: "",
});
const chip = (on: boolean) => `rounded-2xl border bg-card px-3 py-2.5 text-sm font-semibold ${on ? "border-2 border-accent" : "border-line"}`;
const label = "mb-2 mt-5 text-xs font-bold tracking-[0.08em] text-muted";

export default function PagoPage() {
  return (
    <Suspense>
      <ById />
    </Suspense>
  );
}

function ById() {
  const id = useSearchParams().get("id");
  return <Pago key={id ?? "new"} id={id} />;
}

function Pago({ id }: { id: string | null }) {
  const router = useRouter();
  const { finance, uid, reload } = useFinance();
  const [draft, setDraft] = useState<PaymentDraft>(emptyDraft);
  const [errors, setErrors] = useState<Partial<Record<PaymentField, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [readOnly, setReadOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payees, setPayees] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ path: string; url: string | null } | null>(null);
  const [removed, setRemoved] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const set = (patch: Partial<PaymentDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
  };

  useEffect(() => {
    supabase
      .from("manual_payments")
      .select("counterparty")
      .order("paid_at", { ascending: false })
      .limit(500)
      .then(({ data }) => setPayees(distinctPayees((data ?? []).map((r) => r.counterparty))));
  }, []);

  useEffect(() => {
    if (!id) return;
    supabase
      .from("manual_payments")
      .select("owner_id,method,amount,paid_at,concept,counterparty,reference,category_id,notes,evidence_path")
      .eq("id", id)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (error || !data) {
          setLoading(false);
          setReadOnly(true);
          return setMessage("No se encontró el pago");
        }
        if (data.owner_id !== uid) {
          setReadOnly(true);
          setMessage("Solo puedes editar tus propios pagos");
        }
        const paid = new Date(data.paid_at);
        const two = (n: number) => String(n).padStart(2, "0");
        setDraft({
          method: data.method,
          amountText: Number(data.amount).toFixed(2),
          date: `${paid.getFullYear()}-${two(paid.getMonth() + 1)}-${two(paid.getDate())}`,
          time: paid.toTimeString().slice(0, 5),
          concept: data.concept,
          counterparty: data.counterparty ?? "",
          reference: data.reference ?? "",
          categoryId: data.category_id,
          notes: data.notes ?? "",
        });
        if (data.evidence_path) {
          const signed = await supabase.storage.from(BUCKET).createSignedUrl(data.evidence_path, SIGNED_SECONDS);
          setSaved({ path: data.evidence_path, url: signed.data?.signedUrl ?? null });
        }
        setLoading(false);
      });
  }, [id, uid]);

  const household = finance.members.find((m) => m.user_id === uid)!.household_id;

  function attach(picked: File | undefined) {
    if (!picked) return setFile(null);
    const problem = !EVIDENCE_TYPES[picked.type]
      ? "Formato de evidencia no soportado (usa JPG, PNG, WEBP o PDF)"
      : picked.size > MAX_EVIDENCE_BYTES ? "El archivo supera 10 MB" : null;
    setMessage(problem);
    setFile(problem ? null : picked);
    if (!problem) setRemoved(false);
  }

  async function addCategory() {
    const name = newCategory?.trim();
    if (!name) return;
    const existing = finance.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      set({ categoryId: existing.id });
      return setNewCategory(null);
    }
    const { data, error } = await supabase.from("categories").insert({ household_id: household, name }).select("id").single();
    if (error) return setMessage("No se pudo crear la categoría.");
    set({ categoryId: data.id });
    setNewCategory(null);
    reload();
  }

  const done = () => router.push("/efectivo");

  async function save(event: FormEvent) {
    event.preventDefault();
    const result = validatePayment(draft);
    if (!result.ok) return setErrors(result.errors);
    setBusy(true);
    setMessage(null);
    let uploaded: string | null = null;
    let finalPath = removed ? null : saved?.path ?? null;
    if (file) {
      const path = evidencePath(household, uid, crypto.randomUUID(), file.type)!;
      const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (upload.error) {
        setBusy(false);
        return setMessage("No se pudo subir el comprobante. Intenta otra vez.");
      }
      uploaded = finalPath = path;
    }
    const values = { ...result.value, evidence_path: finalPath };
    const { data, error } = id
      ? await supabase.from("manual_payments").update(values).eq("id", id).select("id")
      : await supabase.from("manual_payments").insert({ ...values, household_id: household, owner_id: uid }).select("id");
    if (error || !data?.length) {
      // Que no quede un archivo suelto si el pago no se guardó.
      if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded]);
      setBusy(false);
      return setMessage("No se pudo guardar. Revisa tu conexión e intenta otra vez.");
    }
    // La evidencia anterior se descarta solo después de guardar.
    if (saved && saved.path !== finalPath) await supabase.storage.from(BUCKET).remove([saved.path]);
    done();
  }

  async function remove() {
    if (!id || !window.confirm(`¿Eliminar pago? ${draft.concept}. También se borra su comprobante.`)) return;
    setBusy(true);
    const { data, error } = await supabase.from("manual_payments").delete().eq("id", id).select("id");
    if (error || !data?.length) {
      setBusy(false);
      return setMessage("No se pudo eliminar. Intenta otra vez.");
    }
    if (saved) await supabase.storage.from(BUCKET).remove([saved.path]);
    done();
  }

  if (loading) return <p className="text-muted">Cargando…</p>;

  const problem = (field: PaymentField) =>
    errors[field] ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors[field]}</p> : null;

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-md">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={() => (window.history.length > 1 ? router.back() : done())}
          className="py-2 font-semibold text-accent">Cancelar</button>
        <h1 className="text-lg font-bold">{id ? "Editar pago" : "Efectivo o transferencia"}</h1>
        <span className="w-16" />
      </div>
      {message ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{message}</p> : null}

      {/* Fuera del fieldset: tu pareja también puede abrir el comprobante. */}
      {saved?.url && !removed ? (
        <a href={saved.url} target="_blank" rel="noopener noreferrer" className="mb-3 block py-2 font-semibold text-accent">
          Ver comprobante guardado
        </a>
      ) : null}

      <fieldset disabled={readOnly || busy} className="min-w-0">
        <div className="grid grid-cols-2 gap-2">
          {(["cash", "transfer"] as const).map((method) => (
            <button type="button" key={method} aria-pressed={draft.method === method} onClick={() => set({ method })}
              className={chip(draft.method === method)}>
              {method === "cash" ? "Efectivo" : "Transferencia"}
            </button>
          ))}
        </div>

        <Card className="mt-3 text-center">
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
        <input className={fieldClass} aria-label="Concepto" placeholder="Ej. Renta, mandado" value={draft.concept}
          onChange={(e) => set({ concept: e.target.value })} />
        {problem("concept")}
        <input className={`${fieldClass} mt-2`} aria-label="Pagado a" placeholder="Pagado a (opcional)" list="payees"
          value={draft.counterparty} onChange={(e) => set({ counterparty: e.target.value })} />
        <datalist id="payees">{payees.map((p) => <option key={p} value={p} />)}</datalist>

        <p className={label}>FECHA Y HORA</p>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div className="min-w-0 flex-1"><DatePickerField value={draft.date} max={todayIso()} onChange={(date) => set({ date })} /></div>
          <input className={`${fieldClass} w-32 appearance-none`} type="time" aria-label="Hora" value={draft.time}
            onChange={(e) => set({ time: e.target.value })} />
        </div>
        {problem("time")}

        <p className={label}>REFERENCIA</p>
        <input className={fieldClass} aria-label="Referencia" placeholder="Clave de rastreo / referencia (opcional)"
          value={draft.reference} onChange={(e) => set({ reference: e.target.value })} />

        <p className={label}>CATEGORÍA</p>
        <select className={fieldClass} aria-label="Categoría" value={draft.categoryId ?? ""}
          onChange={(e) => set({ categoryId: e.target.value || null })}>
          <option value="">Sin categoría</option>
          {finance.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {newCategory === null ? (
          <button type="button" onClick={() => setNewCategory("")} className="mt-2 py-1 text-sm font-semibold text-accent">+ Nueva</button>
        ) : (
          <div className="mt-2 flex gap-2">
            <input className={`${fieldClass} min-w-0`} autoFocus aria-label="Nombre de la categoría" placeholder="Nombre" value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } }} />
            <button type="button" onClick={addCategory} className={chip(false)}>Agregar</button>
          </div>
        )}

        <p className={label}>NOTAS (OPCIONAL)</p>
        <textarea className={fieldClass} rows={2} aria-label="Notas" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />

        {readOnly ? null : (
          <>
            <p className={label}>COMPROBANTE</p>
            {/* Con los tipos explícitos, el iPhone convierte sus fotos HEIC a JPG al elegirlas. */}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="Comprobante"
              className="w-full text-sm text-muted" onChange={(e) => attach(e.target.files?.[0])} />
            {saved && !removed && !file ? (
              <button type="button" onClick={() => setRemoved(true)} className="mt-2 py-1 text-sm font-semibold text-accent">
                Quitar comprobante
              </button>
            ) : null}
            {!saved && !file ? <p className="mt-1 text-sm text-muted">Sin comprobante. Adjunta una captura o foto como evidencia.</p> : null}
            <button type="submit" className={`${primaryButton} mt-6 w-full`}>{busy ? "Guardando…" : "Guardar pago"}</button>
            {id ? (
              <button type="button" onClick={remove} className="mt-3 w-full py-3 font-semibold text-red-600 dark:text-red-400">
                Eliminar pago
              </button>
            ) : null}
          </>
        )}
      </fieldset>
    </form>
  );
}
