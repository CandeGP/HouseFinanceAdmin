import { TUTORIALS } from "@/lib/tutorials";
import { Card, Glyph } from "./ui";

export function TutorialList() {
  return (
    <div className="flex flex-col gap-2">
      {TUTORIALS.map((t) => (
        <Card key={t.title} className="!p-4">
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t.title}</span>
                <span className="block text-sm text-muted">{t.summary}</span>
              </span>
              <Glyph d="M6 9l6 6 6-6" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <ol className="mt-3 space-y-3">
              {t.steps.map((step, i) => (
                <li key={step} className="flex gap-3">
                  <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-on-accent">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </details>
        </Card>
      ))}
    </div>
  );
}
