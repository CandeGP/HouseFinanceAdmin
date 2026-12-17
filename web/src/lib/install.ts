// ¿Corre como app instalada (PWA) o en el navegador?, ¿en qué sistema?, y el aviso nativo de instalar.
export type Platform = "ios" | "android" | "desktop";

/** iPadOS 13+ se anuncia como Mac: lo delata la pantalla táctil. */
export const platformOf = (userAgent: string, touchPoints = 0): Platform =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1) ? "ios" : /Android/.test(userAgent) ? "android" : "desktop";

/** Instalada = abierta sin la barra del navegador (Android/escritorio por display-mode; Safari por navigator.standalone). */
export const installedFrom = (displayModes: boolean[], iosStandalone: boolean | undefined): boolean => iosStandalone === true || displayModes.some(Boolean);

export const isInstalled = (): boolean =>
  typeof window !== "undefined" &&
  installedFrom(
    ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"].map((mode) => window.matchMedia(`(display-mode: ${mode})`).matches),
    (navigator as { standalone?: boolean }).standalone,
  );

export const currentPlatform = (): Platform => platformOf(navigator.userAgent, navigator.maxTouchPoints);

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Chrome lanza «beforeinstallprompt» una vez y muy temprano: se guarda aquí para cuando se abra Cuenta.
let deferred: InstallEvent | null = null;
const CHANGED = "install-changed";

export function listenInstall(): () => void {
  const onPrompt = (event: Event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    window.dispatchEvent(new Event(CHANGED));
  };
  const onInstalled = () => {
    deferred = null;
    window.dispatchEvent(new Event(CHANGED));
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const canPromptInstall = () => deferred !== null;
export const onInstallChange = (handler: () => void) => {
  window.addEventListener(CHANGED, handler);
  return () => window.removeEventListener(CHANGED, handler);
};

/** Abre el diálogo nativo de instalar; true si la persona aceptó. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}
