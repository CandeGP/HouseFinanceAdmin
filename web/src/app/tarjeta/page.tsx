"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CardForm } from "@/components/CardForm";

export default function TarjetaPage() {
  return (
    <Suspense>
      <ById />
    </Suspense>
  );
}

function ById() {
  const id = useSearchParams().get("id");
  return <CardForm key={id ?? "new"} id={id} />;
}
