"use client";

import { TutorialList } from "@/components/TutorialList";
import { PageTitle } from "@/components/ui";

export default function Tutoriales() {
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Tutoriales" back={{ href: "/cuenta", label: "Cuenta" }} subtitle="Tócalos para ver los pasos." />
      <TutorialList />
    </div>
  );
}
