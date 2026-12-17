// Bloqueo local con Face ID / huella (passkey del dispositivo), como el de Android: al abrir o volver tras
// un minuto fuera se pide desbloquear. shortcut: es una puerta de la pantalla en este dispositivo, no
// verifica la firma en un servidor; protege contra quien toma el teléfono, no contra quien lo manipula.

import { isInstalled } from "./install.ts";

const KEY = "app_lock";

/** Mismo plazo que Android (LOCK_GRACE_MS). */
export const LOCK_GRACE_MS = 60_000;

export const shouldLock = (enabled: boolean, leftAtMs: number | null, nowMs: number, graceMs = LOCK_GRACE_MS): boolean =>
  enabled && (leftAtMs === null || nowMs - leftAtMs >= graceMs);

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const lockEnabled = (): boolean => {
  try {
    return Boolean(localStorage.getItem(KEY));
  } catch {
    return false;
  }
};

/** El bloqueo es de la app instalada: en una pestaña del navegador (que en Android comparte almacenamiento) no estorba. */
export const lockActive = (): boolean => lockEnabled() && isInstalled();

export const clearLock = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento no había bloqueo que quitar.
  }
};

export async function lockSupported(): Promise<boolean> {
  try {
    return Boolean(window.PublicKeyCredential) && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Crea la passkey del dispositivo (pide Face ID / huella) y recuerda su id. false si se cancela o falla. */
export async function enableLock(): Promise<boolean> {
  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: "Finanzas en pareja" },
        user: { id: random(16), name: "bloqueo", displayName: "Bloqueo de la app" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!credential) return false;
    localStorage.setItem(KEY, toBase64Url(new Uint8Array(credential.rawId)));
    return true;
  } catch {
    return false;
  }
}

/** Pide Face ID / huella con la passkey guardada. true solo si la persona se verificó. */
export async function unlock(): Promise<boolean> {
  try {
    const id = localStorage.getItem(KEY);
    if (!id) return true;
    const result = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id: fromBase64Url(id) }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    return result !== null;
  } catch {
    return false;
  }
}
