"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

/** Barra flotante inferior (solo en pantallas angostas). */
export function Dock() {
  const pathname = usePathname();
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
      {/* En Efectivo el «+» registra un pago. */}
      <Link href={pathname === "/efectivo" ? "/pago" : "/gasto"} aria-label={pathname === "/efectivo" ? "Nuevo pago" : "Nuevo gasto"}
        className="-mt-8 grid size-16 shrink-0 place-items-center rounded-full border-4 border-dock text-3xl font-semibold text-on-accent shadow-btn [background:var(--accent-grad)]">
        +
      </Link>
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
