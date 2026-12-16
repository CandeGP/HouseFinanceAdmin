"use client";

import { useEffect, useState } from "react";
import { applyTheme, currentTheme, THEMES, type ThemeId } from "@/lib/theme";

export function ThemePicker() {
  const [theme, setTheme] = useState<ThemeId>("dark");
  useEffect(() => setTheme(currentTheme()), []);
  return (
    <div role="radiogroup" aria-label="Apariencia" className="grid grid-cols-3 gap-2">
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={theme === t.id}
          onClick={() => { applyTheme(t.id); setTheme(t.id); }}
          className={`rounded-2xl border bg-card px-3 py-4 font-semibold ${theme === t.id ? "border-2 border-accent" : "border-line"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
