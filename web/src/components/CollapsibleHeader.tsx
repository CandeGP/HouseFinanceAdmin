"use client";

import { useEffect, useRef, type ReactNode } from "react";

export type HeaderPart = { node: ReactNode; hide?: boolean };

/**
 * Encabezado pegado arriba hecho de partes en orden. Las `hide` se esconden al bajar (de arriba hacia abajo) y
 * reaparecen al subir, siguiendo el dedo píxel a píxel; las demás (título, resumen, buscador) siempre se ven.
 * Solo se mueve con transform: el alto de la caja no cambia, así que la lista no brinca.
 */
export function CollapsibleHeader({ parts }: { parts: HeaderPart[] }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const outer = useRef<(HTMLDivElement | null)[]>([]);
  const inner = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let last = window.scrollY;
    let hidden = 0; // píxeles escondidos en total, de 0 (completo) a la suma de las partes `hide`
    const update = () => {
      const mark = sentinel.current;
      const box = wrap.current;
      const back = bg.current;
      if (!mark || !box || !back) return;
      const heights = parts.map((part, i) => (part.hide ? outer.current[i]?.offsetHeight ?? 0 : 0));
      const total = heights.reduce((sum, h) => sum + h, 0);
      // El rebote de iOS da scrollY negativo o pasado del final: se recorta para que no mueva el encabezado.
      const y = Math.min(Math.max(window.scrollY, 0), Math.max(document.documentElement.scrollHeight - window.innerHeight, 0));
      const stuck = mark.getBoundingClientRect().top <= (parseFloat(getComputedStyle(box).top) || 0) + 0.5;
      hidden = stuck ? Math.min(Math.max(hidden + (y - last), 0), total) : 0;
      last = y;
      let remaining = hidden;
      let shifted = 0; // lo ya escondido por las partes de arriba: las de abajo suben otro tanto
      parts.forEach((_, i) => {
        const own = Math.min(remaining, heights[i]);
        remaining -= own;
        const el = outer.current[i];
        if (el) el.style.transform = `translateY(${-shifted}px)`;
        const content = inner.current[i];
        if (content) content.style.transform = `translateY(${-own}px)`;
        shifted += own;
      });
      back.style.height = `${box.offsetHeight - hidden}px`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update); // p. ej. cuando salen las sugerencias del buscador
    if (wrap.current) observer.observe(wrap.current);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
    // `parts` solo cambia en su contenido; qué partes se esconden es fijo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden="true" />
      <div ref={wrap} className="pointer-events-none sticky z-10 -mx-4 px-4 pb-2 sm:-mx-6 sm:px-6" style={{ top: "env(safe-area-inset-top, 0px)" }}>
        <div ref={bg} className="absolute inset-x-0 top-0 backdrop-blur-xl"
          style={{ background: "color-mix(in srgb, var(--canvas) 86%, transparent)" }} />
        {parts.map((part, i) => (
          <div key={i} ref={(el) => { outer.current[i] = el; }}
            className={`pointer-events-auto relative ${part.hide ? "overflow-hidden" : ""}`}>
            {part.hide ? <div ref={(el) => { inner.current[i] = el; }}>{part.node}</div> : part.node}
          </div>
        ))}
      </div>
    </>
  );
}
