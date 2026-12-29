import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cardAccent, cardLabel, type CardIdentity } from "@/lib/cards";
import { monthLabel, mxn } from "@/lib/format";
import { categoryVisual, GLYPH_PATHS } from "@/lib/categoryVisual";

/** Trazo de 24×24 en línea (sin librería de íconos). */
export function Glyph({ d, className = "size-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Cuadro de 42 px con el ícono de la categoría sobre su color suave, igual que `IconTile` de Android. */
export function IconTile({ category }: { category: string | null | undefined }) {
  const { glyph, color } = categoryVisual(category);
  return (
    <span aria-hidden className="grid size-[42px] shrink-0 place-items-center rounded-[14px]" style={{ background: `${color}38`, color }}>
      <Glyph d={GLYPH_PATHS[glyph]} />
    </span>
  );
}

/** «← Volver»: flecha y texto, para dentro de un botón o enlace. */
export function BackLabel({ children = "Volver" }: { children?: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5"><Glyph d="M19 12H5M11 6l-6 6 6 6" />{children}</span>;
}

/** «✎ Editar»: lápiz y texto. */
export function EditLabel() {
  return <span className="inline-flex items-center gap-1.5"><Glyph d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" className="size-4" />Editar</span>;
}

/** Superficie base: tarjeta blanca de 12px con sombra teñida de navy, sin borde. */
export function Card({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`rounded-3xl border border-line bg-card p-6 shadow-card backdrop-blur ${className}`} style={style}>
      {children}
    </div>
  );
}

/** Tarjeta de crédito identificada por el color de su banco y "Banco ••1234". */
export function CardChip({ card }: { card: CardIdentity }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: cardAccent(card) }} />
      {cardLabel(card)}
    </span>
  );
}

/** Etiqueta en píldora: categorías, modo de pago, estado. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-canvas px-2 py-1.5 text-[10px] font-semibold uppercase leading-none tracking-[0.04em] text-smoke">
      {children}
    </span>
  );
}

export function Stat({ label, value, hint, compact }: { label: string; value: string; hint?: string; compact?: boolean }) {
  return (
    <Card className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-smoke">{label}</p>
      <p className={`mt-2 font-semibold tracking-[-0.03em] ${compact ? "text-2xl" : "text-3xl"}`}>{value}</p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </Card>
  );
}

/** Barra de uso: porcentaje 0–100 (se recorta). */
export function Bar({ pct }: { pct: number }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-mist">
      <div className="h-full rounded-full" style={{ width: `${width}%`, background: "var(--accent-grad)" }} />
    </div>
  );
}

export function PageTitle({ title, subtitle, back, actions, compact }: {
  title: string; subtitle?: string; back?: { href: string; label: string }; actions?: ReactNode; compact?: boolean;
}) {
  return (
    <header className={compact ? "mb-2" : "mb-5 md:mb-8"}>
      {back ? <Link href={back.href} className="mb-2 inline-flex min-h-11 items-center font-semibold text-accent"><BackLabel>{back.label}</BackLabel></Link> : null}
      <div className="relative flex items-center justify-between gap-2">
        <h1 className="text-[clamp(32px,7vw,100px)] font-bold leading-[0.95] tracking-[-0.05em] [word-spacing:0.08em]">{title}</h1>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      {subtitle ? <p className="mt-4 max-w-xl text-lg text-muted">{subtitle}</p> : null}
    </header>
  );
}

/** Mes con su total y flechas para moverse (Gastos y Efectivo). */
export function MonthCard({ month, total, hint, onShift }: {
  month: string; total: number; hint: string; onShift: (delta: number) => void;
}) {
  const arrow = "grid size-11 place-items-center rounded-full bg-mist text-xl font-semibold";
  return (
    <Card className="mt-3 flex items-center justify-between !p-4">
      <button className={arrow} aria-label="Mes anterior" onClick={() => onShift(-1)}>‹</button>
      <div className="text-center">
        <p className="text-sm font-semibold first-letter:uppercase">{monthLabel(month)}</p>
        <p className="text-3xl font-bold tracking-[-0.03em]">{mxn(total)}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <button className={arrow} aria-label="Mes siguiente" onClick={() => onShift(1)}>›</button>
    </Card>
  );
}

export const primaryButton =
  "rounded-full px-4 py-3 text-base font-semibold text-on-accent shadow-btn [background:var(--accent-grad)] disabled:opacity-50";
export const fieldClass =
  "w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-base text-ink outline-none placeholder:text-smoke focus:border-accent";

export function Switch({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className={`relative h-8 w-14 shrink-0 rounded-full border border-line ${on ? "bg-accent" : "bg-mist"}`}>
      <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-0.5"}`} />
    </button>
  );
}
