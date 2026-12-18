"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * `top` se esconde al bajar y reaparece al subir, siguiendo el dedo (cada píxel que subes lo muestra un píxel);
 * `pinned` queda siempre a la vista. Solo mueve el `top` del sticky: no toca el layout, así que no brinca.
 */
export function CollapsibleHeader({ top, pinned }: { top: ReactNode; pinned: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let last = window.scrollY;
    let shown = 0; // píxeles de `top` que se ven mientras está pegado arriba, de 0 a su alto
    const update = () => {
      const el = wrap.current;
      const hidable = topRef.current;
      if (!el || !hidable) return;
      const height = hidable.offsetHeight;
      // El rebote de iOS da scrollY negativo o pasado del final: se recorta para que no mueva el encabezado.
      const y = Math.min(Math.max(window.scrollY, 0), Math.max(document.documentElement.scrollHeight - window.innerHeight, 0));
      shown = Math.min(Math.max(shown - (y - last), 0), height);
      last = y;
      el.style.top = `calc(${shown - height}px + env(safe-area-inset-top, 0px))`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div ref={wrap} className="sticky z-10 -mx-4 px-4 pb-2 backdrop-blur-xl sm:-mx-6 sm:px-6"
      style={{ background: "color-mix(in srgb, var(--canvas) 86%, transparent)" }}>
      <div ref={topRef}>{top}</div>
      {pinned}
    </div>
  );
}
