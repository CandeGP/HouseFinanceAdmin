"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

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

// Lo que en Android sale al mantener el «+», en arco y con sus colores; en la web un toque abre el menú (iPhone usa esa pulsación para lo suyo).
const ADD = [
  { href: "/gasto", label: "Nuevo gasto", colors: ["#8B7CFF", "#FF6FA8"], icon: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4" },
  { href: "/tarjetas", label: "Pago de tarjeta", colors: ["#3DD6D0", "#4F8CFF"], icon: ICONS.tarjetas },
  { href: "/pago", label: "Efectivo o transf.", colors: ["#FFB547", "#FF6FA8"], icon: "M3 7h18v10H3zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 10v.01M18 14v.01" },
  { href: "/gasto#ticket", label: "Escanear ticket", colors: ["#4ADE80", "#3DD6D0"], icon: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" },
  { href: "/prestamos?new=loan", label: "Prestar a alguien", colors: ["#8B7CFF", "#5B8CFF"], icon: "M3 9l9-5 9 5M5 9v9M9 9v9M15 9v9M19 9v9M3 20h18" },
  { href: "/prestamos?new=split", label: "Dividir cobro", colors: ["#FF6FA8", "#8B7CFF"], icon: "M12 20v-8M12 12L6 5M12 12l6-5M6 5v4M6 5h4M18 7v-4M18 3h-4" },
];

// Radios escalonados (simétricos) para que la etiqueta de una opción no tape a su vecina.
const ARC_RADII: Record<number, number[]> = { 6: [165, 120, 185, 185, 120, 165], 5: [165, 120, 185, 120, 165] };
const ARC_START = 165;
const ARC_END = 15;
const PLUS = "absolute left-1/2 top-0 z-10 grid size-[68px] -translate-x-1/2 -translate-y-[22px] place-items-center rounded-full border-4 border-dock text-3xl font-semibold text-on-accent shadow-btn";

/** Posición (desde el centro del «+») de la opción [index] de [count], repartidas en arco hacia arriba. */
function arcOffset(index: number, count: number) {
  const angle = ((ARC_START - ((ARC_START - ARC_END) / (count - 1)) * index) * Math.PI) / 180;
  const radius = ARC_RADII[count][index];
  return { x: Math.round(radius * Math.cos(angle)), y: -Math.round(radius * Math.sin(angle)) };
}

/** Barra flotante inferior (solo en pantallas angostas). El «+» queda justo al centro, sobre el borde de la barra. */
export function Dock({ solo }: { solo: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const cash = pathname === "/efectivo";
  const actions = ADD.filter((a) => !solo || a.label !== "Dividir cobro");
  const tab = (item: (typeof LEFT)[number]) => {
    const active =
      pathname === item.href ||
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
      {open && !cash ? <button type="button" aria-label="Cerrar menú" className="fixed inset-0 z-20 bg-[#080618]/80 md:hidden" onClick={() => setOpen(false)} /> : null}
      <nav className="fixed inset-x-[18px] bottom-[calc(env(safe-area-inset-bottom)+12px)] z-30 grid h-[72px] grid-cols-[1fr_1fr_68px_1fr_1fr] items-stretch rounded-[30px] border border-line bg-dock backdrop-blur md:hidden">
        {LEFT.map(tab)}
        <div aria-hidden />
        {/* En Efectivo el «+» registra un pago directo. */}
        {cash ? (
          <Link href="/pago" aria-label="Nuevo pago" className={`${PLUS} [background:var(--accent-grad)]`}>+</Link>
        ) : (
          <button type="button" aria-label={open ? "Cerrar" : "Agregar"} aria-expanded={open} onClick={() => setOpen(!open)}
            className={`${PLUS} ${open ? "bg-[#1A1442] text-white" : "[background:var(--accent-grad)]"}`}>
            {open ? "×" : "+"}
          </button>
        )}
        {open && !cash ? (
          <div className="absolute left-1/2 top-0 size-0">
            {actions.map((a, index) => {
              const { x, y } = arcOffset(index, actions.length);
              return (
                <Link key={a.href} href={a.href} onClick={() => setOpen(false)}
                  className="absolute z-10 flex w-[68px] flex-col items-center"
                  style={{ transform: `translate(calc(-50% + ${x}px), calc(-100% + ${y + 12 + 29}px))` }}>
                  <span className="mb-1 text-center text-[11px] font-bold leading-tight text-white">{a.label}</span>
                  <span className="grid size-[58px] place-items-center rounded-full shadow-btn" style={{ background: `linear-gradient(135deg, ${a.colors[0]}, ${a.colors[1]})` }}>
                    <svg viewBox="0 0 24 24" className="size-[26px]" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={a.icon} />
                    </svg>
                  </span>
                </Link>
              );
            })}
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
