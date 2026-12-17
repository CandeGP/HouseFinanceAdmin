import type { NextConfig } from "next";

// Cabeceras de seguridad: nadie puede meter la app en un iframe ni cambiar su base ni cargar plugins.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const config: NextConfig = {
  // Para el diagnóstico de Cuenta: qué despliegue está corriendo.
  env: { NEXT_PUBLIC_BUILD: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7) },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default config;
