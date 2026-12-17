// Resumen del mes como imagen para compartir: lo que se gastó, en qué y cuánto queda por revisar.
import { spendingByCategory } from "./transactions.ts";

export const SUMMARY_CATEGORIES = 6;

export interface MonthSummary {
  title: string;
  total: string;
  count: number;
  pendingReview: number;
  top: { label: string; amount: string; pct: number }[];
}

export function monthSummary(input: {
  title: string;
  items: { amount: number; status: string; category_id: string | null }[];
  categories: { id: string; name: string }[];
  money: (n: number) => string;
}): MonthSummary {
  const confirmed = input.items.filter((t) => t.status === "confirmed");
  const total = confirmed.reduce((sum, t) => sum + t.amount, 0);
  return {
    title: input.title,
    total: input.money(total),
    count: confirmed.length,
    pendingReview: input.items.length - confirmed.length,
    top: spendingByCategory(input.items, input.categories)
      .slice(0, SUMMARY_CATEGORIES)
      .map((s) => ({ label: s.label, amount: input.money(s.total), pct: Math.round(s.pct) })),
  };
}

const WIDTH = 1080;
const ROW = 96;

/** Dibuja el resumen en un canvas (sin librerías) y lo devuelve como PNG. */
export async function renderSummary(summary: MonthSummary): Promise<Blob> {
  const height = 520 + summary.top.length * ROW;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0b2a4a");
  bg.addColorStop(1, "#431b4a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, height);

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 44px system-ui, sans-serif";
  ctx.fillText(`Gastos de ${summary.title}`, 72, 130);
  ctx.font = "800 120px system-ui, sans-serif";
  ctx.fillText(summary.total, 72, 290);
  ctx.font = "400 38px system-ui, sans-serif";
  ctx.globalAlpha = 0.75;
  const pending = summary.pendingReview > 0 ? ` · ${summary.pendingReview} por revisar` : "";
  ctx.fillText(`${summary.count} movimientos${pending}`, 72, 360);
  ctx.globalAlpha = 1;

  summary.top.forEach((row, i) => {
    const y = 450 + i * ROW;
    ctx.font = "600 40px system-ui, sans-serif";
    ctx.fillText(row.label, 72, y);
    ctx.textAlign = "right";
    ctx.fillText(`${row.amount} · ${row.pct}%`, WIDTH - 72, y);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(72, y + 16, WIDTH - 144, 12);
    ctx.fillStyle = "#8b7cff";
    ctx.fillRect(72, y + 16, ((WIDTH - 144) * row.pct) / 100, 12);
    ctx.fillStyle = "#ffffff";
  });

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}

/** Comparte la imagen (hoja de compartir del teléfono) o, si el navegador no puede, la descarga. */
export async function shareSummary(summary: MonthSummary): Promise<"shared" | "downloaded"> {
  const file = new File([await renderSummary(summary)], `resumen-${summary.title.replace(/\s+/g, "-")}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Gastos de ${summary.title}` });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "shared"; // la persona cerró la hoja
    }
  }
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  link.click();
  URL.revokeObjectURL(url);
  return "downloaded";
}
