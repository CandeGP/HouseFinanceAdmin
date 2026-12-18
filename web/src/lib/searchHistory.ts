// Historial corto de búsquedas y sugerencias para la pantalla Buscar.
export const HISTORY_MAX = 4;
export const SUGGESTIONS_MAX = 6;
/** Ideas cuando aún no hay suficientes gastos propios de los que sacar comercios frecuentes. */
export const DEFAULT_IDEAS = ["Súper", "Restaurante", "Gasolina", "Café", "Uber", "Amazon"];

/** La búsqueda más reciente va primero; repetirla (sin importar mayúsculas) la sube en lugar de duplicarla. */
export function pushHistory(history: string[], term: string, max = HISTORY_MAX): string[] {
  const clean = term.trim();
  if (!clean) return history;
  return [clean, ...history.filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(0, max);
}

export const removeHistory = (history: string[], term: string): string[] => history.filter((h) => h !== term);

/** Comercios más repetidos (sin distinguir mayúsculas), completados con ideas generales hasta [max]. */
export function suggestions(merchants: string[], max = SUGGESTIONS_MAX): string[] {
  const counts = new Map<string, { label: string; n: number }>();
  for (const m of merchants) {
    const label = m.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    counts.set(key, { label: counts.get(key)?.label ?? label, n: (counts.get(key)?.n ?? 0) + 1 });
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((c) => c.label);
  const rest = DEFAULT_IDEAS.filter((idea) => !counts.has(idea.toLowerCase()));
  return [...top, ...rest].slice(0, max);
}
