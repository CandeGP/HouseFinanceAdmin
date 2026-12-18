// Ícono y color de una categoría deducidos de su nombre: las mismas reglas que `categoryVisual` de Android.
export type CategoryGlyph = "cart" | "restaurant" | "car" | "movie" | "home" | "receipt" | "category";

/** Paleta de gráficas del tema oscuro de Android (`AppTokens.chart`). */
const CHART = ["#8B7CFF", "#FF6FA8", "#FFB547", "#3DD6D0", "#4ADE80"];

const RULES: { words: string[]; glyph: CategoryGlyph; color: number }[] = [
  { words: ["súper", "super", "compras", "mercado", "tienda"], glyph: "cart", color: 0 },
  { words: ["comida", "restaurante", "café", "cafe"], glyph: "restaurant", color: 1 },
  { words: ["transporte", "gasolina", "auto", "uber"], glyph: "car", color: 2 },
  { words: ["juego", "entreten", "suscrip", "ocio", "cine"], glyph: "movie", color: 3 },
  { words: ["casa", "hogar", "renta", "servicio"], glyph: "home", color: 4 },
];

export function categoryVisual(name: string | null | undefined): { glyph: CategoryGlyph; color: string } {
  const n = (name ?? "").toLowerCase();
  const rule = RULES.find((r) => r.words.some((w) => n.includes(w)));
  if (rule) return { glyph: rule.glyph, color: CHART[rule.color] };
  return name == null ? { glyph: "receipt", color: CHART[3] } : { glyph: "category", color: CHART[0] };
}

/** Trazos de 24×24 de cada ícono (se dibujan con la misma línea que el resto de la web). */
export const GLYPH_PATHS: Record<CategoryGlyph, string> = {
  cart: "M3 4h2l2.4 11h10.2l2-8H6M9 20h.01M17 20h.01",
  restaurant: "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10",
  car: "M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v3h3v-3M17 16v3h3v-3M7 12h10",
  movie: "M4 8h16v12H4zM4 8l3-4h3L7 8M10 8l3-4h3l-3 4M16 8l3-4h1v4",
  home: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  category: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
};
