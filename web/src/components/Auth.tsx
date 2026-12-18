"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { userMessage, validateAccount } from "@/lib/auth";
import { signInThroughRateLimit } from "@/lib/login";
import { supabase } from "@/lib/supabase";
import { GoogleButton } from "./GoogleButton";
import { fieldClass, primaryButton } from "./ui";

/** Código validado antes de crear la cuenta; el alta del hogar lo recupera si hubo que confirmar el correo. */
export const INVITE_KEY = "invite_code";
const WELCOME_KEY = "welcome_seen";
// Con client id se usa el botón de Google (muestra el nombre de la app); sin él, el flujo por redirección.
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">{children}</main>;
}

const errorClass = "text-sm text-red-600 dark:text-red-400";
const linkClass = "py-2 text-center font-semibold text-accent";

export function Auth() {
  const [welcome, setWelcome] = useState(false);
  useEffect(() => {
    try {
      setWelcome(!localStorage.getItem(WELCOME_KEY));
    } catch {
      // Modo privado: se va directo al inicio de sesión.
    }
  }, []);
  if (!welcome) return <AccountForm />;

  const start = () => {
    try {
      localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // Sin almacenamiento la bienvenida vuelve a salir; no impide entrar.
    }
    setWelcome(false);
  };
  return (
    <Centered>
      <h1 className="text-[40px] font-bold leading-none tracking-[-0.04em]">Las finanzas de la casa, claras para los dos</h1>
      <p className="text-lg text-muted">Sabe qué pagar cada quincena, divide cobros y lleva tus compras a meses.</p>
      <ul className="flex flex-col gap-3 font-semibold">
        <li>📅 Tus pagos por quincena, siempre a la vista</li>
        <li>👥 Una casa compartida para tu pareja y tú</li>
        <li>💳 Tus tarjetas, cortes y estados de cuenta</li>
      </ul>
      <button onClick={start} className={primaryButton}>Comenzar</button>
      <button onClick={start} className={linkClass}>¿Ya tienes cuenta? Inicia sesión</button>
    </Centered>
  );
}

type Mode = "signIn" | "signUp" | "code";

function AccountForm() {
  const [mode, setMode] = useState<Mode>("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [code, setCode] = useState("");
  const [household, setHousehold] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const goTo = (next: Mode) => {
    setMode(next);
    setHousehold(null);
    setError(null);
    setNotice(null);
  };
  const needsCode = mode === "code" && !household;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (needsCode) return checkCode();
    if (mode === "signIn") {
      setBusy(true);
      setError(await signInThroughRateLimit(email, password));
      setBusy(false);
      return;
    }
    const invalid = validateAccount(email, password, mode === "code" ? name : undefined);
    if (invalid) return setError(invalid);
    setBusy(true);
    const { data, error: failed } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // Si hay que confirmar el correo, el enlace regresa a esta misma web; el nombre precarga el alta del hogar.
      options: { emailRedirectTo: window.location.origin, data: name.trim() ? { full_name: name.trim() } : {} },
    });
    setBusy(false);
    if (failed) return setError(userMessage(failed.message));
    if (!data.session) setNotice("Revisa tu correo y abre el enlace para confirmar la cuenta. Luego inicia sesión.");
  }

  async function checkCode() {
    const clean = code.trim().toUpperCase();
    if (!clean) return setError("Escribe el código de invitación");
    setBusy(true);
    const { data, error: failed } = await supabase.rpc("check_invite", { p_code: clean });
    setBusy(false);
    if (failed) return setError(userMessage(failed.message));
    if (!data) return setError("El código no existe, ya se usó o venció");
    try {
      localStorage.setItem(INVITE_KEY, clean);
    } catch {
      // Sin almacenamiento habrá que volver a escribirlo en el paso del hogar.
    }
    setCode(clean);
    setHousehold(data as string);
  }

  async function google() {
    setError(null);
    const { error: failed } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (failed) setError("No se pudo entrar con Google. Intenta otra vez.");
  }

  const subtitle = mode === "signUp" ? "Crea tu cuenta"
    : mode === "code" ? household ? `Te unirás a «${household}». Crea tu cuenta.` : "Escribe el código que te compartieron."
    : "Inicia sesión para ver las finanzas de tu casa.";

  return (
    <Centered>
      <h1 className="text-[44px] font-bold leading-[0.95] tracking-[-0.05em] [word-spacing:0.08em]">
        {mode === "signIn" ? "Bienvenido de vuelta" : "Finanzas en pareja"}
      </h1>
      <p className="-mt-2 text-lg text-muted">{subtitle}</p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {needsCode ? (
          <input className={fieldClass} aria-label="Código de invitación" placeholder="Pega el código" autoCapitalize="characters"
            autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        ) : (
          <>
            {mode === "code" ? (
              <input className={fieldClass} aria-label="Tu nombre" placeholder="Tu nombre" autoComplete="given-name"
                value={name} onChange={(e) => setName(e.target.value)} />
            ) : null}
            <input className={fieldClass} type="email" name="email" aria-label="Correo" placeholder="Correo" autoComplete="email"
              value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className={fieldClass} type={show ? "text" : "password"} name="password" aria-label="Contraseña"
              placeholder="Contraseña" autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar contraseña
            </label>
          </>
        )}
        {error ? <p className={errorClass}>{error}</p> : null}
        {notice ? <p className="text-sm font-semibold">{notice}</p> : null}
        <button className={primaryButton} disabled={busy}>
          {busy ? "Un momento…" : needsCode ? "Validar código" : mode === "signIn" ? "Iniciar sesión" : mode === "signUp" ? "Crear cuenta" : "Crear cuenta y unirme"}
        </button>
      </form>
      {process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "true" && !needsCode && GOOGLE_CLIENT_ID ? (
        <GoogleButton clientId={GOOGLE_CLIENT_ID} onError={setError} />
      ) : process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "true" && !needsCode ? (
        <button onClick={google} className="rounded-full border border-line bg-card px-4 py-3 font-semibold shadow-btn">
          Continuar con Google
        </button>
      ) : null}
      {mode === "signIn" ? (
        <>
          <button onClick={() => goTo("code")} className={linkClass}>¿Tienes un código de invitación? Únete</button>
          <button onClick={() => goTo("signUp")} className={linkClass}>Crear una cuenta nueva</button>
        </>
      ) : (
        <button onClick={() => goTo("signIn")} className={linkClass}>Ya tengo cuenta</button>
      )}
    </Centered>
  );
}
