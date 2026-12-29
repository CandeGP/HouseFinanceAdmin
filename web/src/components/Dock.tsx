"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { arcOffsets, arcRadius, nearestIndex, type Point } from "@/lib/dockArc";

// Trazos de 24×24 para los íconos de la barra (sin depender de una librería).
const ICONS = {
  resumen: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  tarjetas: "M3 6h18v12H3zM3 10h18",
  gastos: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  cuenta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-3.5 3.5-5 8-5s8 1.5 8 5",
};

// Las mismas pestañas que Android: dos a cada lado del «+».
const LEFT = [
  { href: "/", label: "Resumen", icon: ICONS.resumen },
  { href: "/tarjetas", label: "Tarjetas", icon: ICONS.tarjetas },
];
const RIGHT = [
  { href: "/gastos", label: "Gastos", icon: ICONS.gastos },
  { href: "/cuenta", label: "Cuenta", icon: ICONS.cuenta },
];

// Lo que en Android sale al mantener el «+»: en arco, de izquierda a derecha y con sus colores.
const ADD = [
  { href: "/tarjetas", label: "Pago de tarjeta", colors: ["#3DD6D0", "#4F8CFF"], icon: ICONS.tarjetas },
  { href: "/pago", label: "Efectivo o transf.", colors: ["#FFB547", "#FF6FA8"], icon: "M3 7h18v10H3zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 10v.01M18 14v.01" },
  { href: "/gasto#ticket", label: "Escanear ticket", colors: ["#4ADE80", "#3DD6D0"], icon: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" },
  { href: "/prestamos?new=loan", label: "Prestar a alguien", colors: ["#8B7CFF", "#5B8CFF"], icon: "M3 9l9-5 9 5M5 9v9M9 9v9M15 9v9M19 9v9M3 20h18" },
  { href: "/prestamos?new=split", label: "Dividir cobro", colors: ["#FF6FA8", "#8B7CFF"], icon: "M12 20v-8M12 12L6 5M12 12l6-5M6 5v4M6 5h4M18 7v-4M18 3h-4" },
];

/** Cuánto hay que mantener presionado el «+» para abrir el arco (como el tiempo de pulsación larga de Android). */
const LONG_PRESS_MS = 400;
const PLUS = "absolute left-1/2 top-0 z-10 grid size-[68px] -translate-x-1/2 -translate-y-[22px] touch-none select-none place-items-center rounded-full border-4 border-dock text-on-accent shadow-btn [-webkit-touch-callout:none]";

/**
 * Barra flotante inferior (solo en pantallas angostas). El «+» queda al centro, sobre el borde de la barra:
 * un toque registra un gasto; mantenerlo presionado abre el arco de opciones, que se puede tocar o elegir
 * deslizando el dedo y soltando sobre una.
 */
export function Dock({ solo }: { solo: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [radius, setRadius] = useState(150);
  const plus = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pressing = useRef(false);
  const held = useRef(false);
  const swallowClick = useRef(false);
  const actions = ADD.filter((a) => !solo || a.label !== "Dividir cobro");
  const offsets = arcOffsets(actions.length, radius);

  useEffect(() => setOpen(false), [pathname]);

  function openArc() {
    setRadius(arcRadius(window.innerWidth));
    setOpen(true);
  }
  function pointFromCenter(event: React.PointerEvent): Point {
    const box = plus.current!.getBoundingClientRect();
    return { x: event.clientX - (box.left + box.width / 2), y: event.clientY - (box.top + box.height / 2) };
  }

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (open) return; // con el arco abierto, el botón es la «×» y cierra con su clic
    event.currentTarget.setPointerCapture(event.pointerId);
    swallowClick.current = false;
    pressing.current = true;
    held.current = false;
    timer.current = setTimeout(() => {
      held.current = true;
      navigator.vibrate?.(10);
      openArc();
    }, LONG_PRESS_MS);
  }
  function onPointerMove(event: React.PointerEvent) {
    if (pressing.current && held.current) setHover(nearestIndex(offsets, pointFromCenter(event)));
  }
  function onPointerUp(event: React.PointerEvent) {
    clearTimeout(timer.current);
    if (!pressing.current) return;
    pressing.current = false;
    swallowClick.current = true; // el clic que sigue a soltar no debe cerrar lo recién abierto
    if (!held.current) return router.push("/gasto");
    const choice = nearestIndex(offsets, pointFromCenter(event));
    setHover(null);
    if (choice !== null) {
      setOpen(false);
      router.push(actions[choice].href);
    }
  }
  function onPointerCancel() {
    clearTimeout(timer.current);
    pressing.current = false;
    setHover(null);
  }
  function onClick(event: React.MouseEvent) {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    if (open) setOpen(false);
    else if (event.detail === 0) router.push("/gasto"); // teclado o lector de pantalla
  }
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowUp" && !open) {
      event.preventDefault();
      openArc();
    } else if (event.key === "Escape") setOpen(false);
  }

  const tab = (item: (typeof LEFT)[number]) => {
    const active =
      pathname === item.href ||
      (item.href === "/tarjetas" && pathname === "/detalle") ||
      (item.href === "/gastos" && (pathname === "/meses" || pathname === "/efectivo")) ||
      (item.href === "/cuenta" && pathname.startsWith("/cuenta/"));
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
        className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={item.icon} />
        </svg>
        {item.label}
      </Link>
    );
  };

  return (
    <>
      {open ? <button type="button" aria-label="Cerrar menú" className="fixed inset-0 z-20 bg-[#080618]/80 md:hidden" onClick={() => setOpen(false)} /> : null}
      <nav className="fixed inset-x-[18px] bottom-[calc(env(safe-area-inset-bottom)+12px)] z-30 grid h-[72px] grid-cols-[1fr_1fr_68px_1fr_1fr] items-stretch rounded-[30px] border border-line bg-dock backdrop-blur md:hidden">
        {LEFT.map(tab)}
        <div aria-hidden />
        <button ref={plus} type="button" aria-label={open ? "Cerrar" : "Nuevo gasto. Mantén presionado para más opciones"}
          aria-haspopup="menu" aria-expanded={open} onClick={onClick} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
          className={`${PLUS} ${open ? "bg-[#1A1442] text-white" : "[background:var(--accent-grad)]"}`}>
          {/* Dibujado y no como texto: la «+» de la tipografía no queda centrada en iOS. Girado 45° es la «×». */}
          <svg viewBox="0 0 24 24" className={`size-8 ${open ? "rotate-45" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        {open ? (
          <div className="absolute left-1/2 top-3 size-0">
            {actions.map((a, index) => (
              <Link key={a.href} href={a.href} onClick={() => setOpen(false)}
                className="absolute z-10 flex w-[76px] flex-col items-center"
                style={{ left: offsets[index].x, top: offsets[index].y, transform: "translate(-50%, calc(-100% + 29px))" }}>
                <span className={`mb-1 text-center text-xs leading-tight text-white ${hover === index ? "font-extrabold" : "font-bold"}`}>{a.label}</span>
                <span className={`grid size-[58px] place-items-center rounded-full shadow-btn transition-transform ${hover === index ? "scale-[1.2] ring-[3px] ring-white" : ""}`}
                  style={{ background: `linear-gradient(135deg, ${a.colors[0]}, ${a.colors[1]})` }}>
                  <svg viewBox="0 0 24 24" className="size-[26px]" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={a.icon} />
                  </svg>
                </span>
              </Link>
            ))}
          </div>
        ) : null}
        {RIGHT.map(tab)}
      </nav>
    </>
  );
}

/** Pestañas de Gastos, como en Android. */
export function GastosTabs() {
  const pathname = usePathname();
  return (
    <div className="mb-5 flex gap-1 rounded-full bg-mist p-1 text-sm font-semibold">
      {[
        { href: "/gastos", label: "Movimientos" },
        { href: "/efectivo", label: "Efectivo" },
        { href: "/meses", label: "A meses" },
      ].map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined}
          className={`flex-1 rounded-full py-2 text-center ${pathname === t.href ? "bg-card-solid shadow-card" : "text-muted"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}
