import { TUTORIALS } from "@/lib/tutorials";
import { Card } from "./ui";

export function TutorialList() {
  return (
    <div className="flex flex-col gap-2">
      {TUTORIALS.map((t) => (
        <Card key={t.title} className="!p-4">
          <details>
            <summary className="cursor-pointer">
              <span className="font-semibold">{t.title}</span>
              <span className="block text-sm text-muted">{t.summary}</span>
            </summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              {t.steps.map((step) => <li key={step}>{step}</li>)}
            </ol>
          </details>
        </Card>
      ))}
    </div>
  );
}
