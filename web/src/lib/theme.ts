// Las tres apariencias de Android (Oscuro por defecto). Los colores viven en globals.css.
export const THEMES = [
  { id: "dark", label: "Oscuro", bar: "#0a2a4a" },
  { id: "light", label: "Claro", bar: "#eae3ff" },
  { id: "minimal", label: "Minimal", bar: "#0e0f13" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

const KEY = "theme";

export const currentTheme = (): ThemeId =>
  THEMES.find((t) => t.id === document.documentElement.dataset.theme)?.id ?? "dark";

export function applyTheme(id: ThemeId): void {
  document.documentElement.dataset.theme = id;
  const bar = THEMES.find((t) => t.id === id)!.bar;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Modo privado: el tema dura lo que la pestaña.
  }
}

/** Corre en <head> antes de pintar, para que no parpadee el tema equivocado. */
export const themeBootScript = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="minimal")document.documentElement.dataset.theme=t}catch(e){}`;
