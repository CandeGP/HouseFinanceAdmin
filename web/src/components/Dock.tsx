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

// Lo que en Android sale al mantener el «+»; en la web un toque abre el menú (iPhone usa esa pulsación para lo suyo).
const ADD = [
  { href: "/gasto", label: "Nuevo gasto" },
  { href: "/gasto#ticket", label: "Escanear ticket" },
  { href: "/tarjetas", label: "Pago de tarjeta" },
  { href: "/pago", label: "Efectivo o transf." },
  { href: "/prestamos?new=loan", label: "Prestar a alguien" },
  { href: "/prestamos?new=split", label: "Dividir cobro" },
];

const PLUS = "-mt-8 grid size-16 shrink-0 place-items-center rounded-full border-4 border-dock text-3xl font-semibold text-on-accent shadow-btn [background:var(--accent-grad)]";

/** Barra flotante inferior (solo en pantallas angostas). */
export function Dock({ solo }: { solo: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const tab = (item: (typeof LEFT)[number]) => {
    const active =
      pathname === item.href ||
      (item.href === "/gastos" && (pathname === "/meses" || pathname === "/efectivo")) ||
      (item.href === "/cuenta" && pathname.startsWith("/cuenta/"));
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
        className={`flex min-w-16 flex-col items-center gap-1 py-2 text-[11px] font-semibold ${active ? "text-accent" : "text-muted"}`}>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={item.icon} />
        </svg>
        {item.label}
      </Link>
    );
  };

  return (
    <nav className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-20 flex h-16 items-center justify-around rounded-[30px] border border-line bg-dock backdrop-blur md:hidden">
      {LEFT.map(tab)}
      {/* En Efectivo el «+» registra un pago directo. */}
      {pathname === "/efectivo" ? (
        <Link href="/pago" aria-label="Nuevo pago" className={PLUS}>+</Link>
      ) : (
        <button type="button" aria-label="Agregar" aria-expanded={open} className={PLUS} onClick={() => setOpen(!open)}>+</button>
      )}
      {open && pathname !== "/efectivo" ? (
        <>
          {/* El desenfoque de la barra crea su propio bloque: el fondo se estira hacia arriba desde ella. */}
          <button type="button" aria-label="Cerrar menú" className="absolute -inset-x-3 bottom-full h-dvh" onClick={() => setOpen(false)} />
          <ul className="absolute inset-x-6 bottom-full mb-10 overflow-hidden rounded-3xl border border-line bg-card-solid shadow-card">
            {ADD.filter((a) => !solo || a.label !== "Dividir cobro").map((a) => (
              <li key={a.href} className="border-b border-line last:border-0">
                <Link href={a.href} className="block px-5 py-3.5 font-semibold" onClick={() => setOpen(false)}>{a.label}</Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {RIGHT.map(tab)}
    </nav>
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
