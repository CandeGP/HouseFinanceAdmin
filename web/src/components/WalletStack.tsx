"use client";

import { inkFor } from "@/lib/card";
import { cardAccent } from "@/lib/cards";
import type { Card } from "@/lib/data";

const FACE_HEIGHT = 210;
const PEEK_HEIGHT = 56;

const BRAND_NAME: Record<string, string> = { amex: "AMEX", visa: "VISA" };

/** Lo que se dibuja dentro de la tarjeta: la de al frente se ve completa (chip, número y banco). */
function FaceContent({ card, front, ink }: { card: CardFaceData; front: boolean; ink: string }) {
  return (
    <>
      {front ? <span aria-hidden className="absolute -right-14 -top-[70px] size-[220px] rounded-full bg-white/15" /> : null}
      <span className="relative flex w-full items-center gap-2.5">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold" style={{ background: `${ink}2e` }}>
          {card.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{card.name}</span>
        <span className="shrink-0 text-[15px] font-semibold">
          {front ? (card.frozen ? "Congelada" : card.kind === "debit" ? "Débito" : "Crédito") : `•••• ${card.last4}`}
        </span>
      </span>
      {front ? (
        <>
          <span aria-hidden className="relative mt-[26px] block h-8 w-11 rounded-[7px] bg-gradient-to-br from-[#F3F3F3] to-[#C9C9C9]" />
          <span className="flex-1" />
          <span className="relative flex w-full items-end justify-between gap-3">
            <span className="text-xl font-bold tracking-[2px]">•••• •••• •••• {card.last4}</span>
            <span className="min-w-0 truncate text-base font-extrabold italic">{card.brand ? (BRAND_NAME[card.brand] ?? "Mastercard") : card.bank}</span>
          </span>
        </>
      ) : null}
    </>
  );
}

/** Los datos mínimos para dibujar una tarjeta (también sirve para la vista previa al editarla). */
export type CardFaceData = Pick<Card, "id" | "name" | "bank" | "last4" | "color" | "brand" | "kind" | "frozen">;

const faceBackground = (base: string) =>
  `linear-gradient(135deg, color-mix(in srgb, ${base} 82%, white), color-mix(in srgb, ${base} 82%, black))`;

/** La tarjeta completa, sola: para el detalle y la vista previa del formulario. */
export function CardVisual({ card }: { card: CardFaceData }) {
  const base = cardAccent(card);
  const ink = inkFor(base);
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[26px] px-[22px] py-[18px] shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
      style={{ height: FACE_HEIGHT, color: ink, background: faceBackground(base) }}>
      <FaceContent card={card} front ink={ink} />
    </div>
  );
}

/** La tarjeta con su color dentro de la cartera. */
function CardFace({ card, front, offset, order, onSelect }: { card: Card; front: boolean; offset: number; order: number; onSelect: () => void }) {
  const base = cardAccent(card);
  const ink = inkFor(base);
  return (
    <button
      type="button"
      aria-label={`Ver ${card.name}`}
      aria-pressed={front}
      onClick={onSelect}
      className={`absolute inset-x-0 flex flex-col overflow-hidden rounded-[26px] px-[22px] text-left transition-[top] duration-300 ${front ? "py-[18px] shadow-[0_10px_24px_rgba(0,0,0,0.35)]" : "py-4 shadow-[0_4px_10px_rgba(0,0,0,0.25)]"}`}
      style={{ top: offset, height: FACE_HEIGHT, zIndex: order, color: ink, background: faceBackground(base) }}
    >
      <FaceContent card={card} front={front} ink={ink} />
    </button>
  );
}

/** Tus tarjetas apiladas como en una cartera: las de atrás asoman con su nombre y la elegida va al frente completa. */
export function WalletStack({ cards, selectedId, onSelect }: { cards: Card[]; selectedId: string; onSelect: (id: string) => void }) {
  const ordered = [...cards.filter((c) => c.id !== selectedId), ...cards.filter((c) => c.id === selectedId)];
  return (
    <div className="relative w-full" style={{ height: FACE_HEIGHT + PEEK_HEIGHT * (ordered.length - 1) }}>
      {ordered.map((card, index) => (
        <CardFace key={card.id} card={card} front={index === ordered.length - 1} offset={PEEK_HEIGHT * index} order={index} onSelect={() => onSelect(card.id)} />
      ))}
    </div>
  );
}
