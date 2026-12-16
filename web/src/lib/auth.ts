// Alta de cuenta, hogar y errores, con las mismas reglas y textos que Android (SessionViewModel, ErrorMessages).
export const MIN_PASSWORD_LENGTH = 6;

export function validateAccount(email: string, password: string, name?: string): string | null {
  if (name !== undefined && !name.trim()) return "Escribe tu nombre";
  if (!email.trim()) return "Escribe tu correo";
  if (password.length < MIN_PASSWORD_LENGTH) return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`;
  return null;
}

const KNOWN: [RegExp, string][] = [
  [/already registered/i, "Ese correo ya está registrado"],
  [/invalid or expired invite/i, "La invitación no es válida o ya expiró"],
  [/household is full/i, "Este hogar ya tiene el máximo de miembros"],
  [/members_user_id_fkey|JWT/i, "Tu sesión ya no es válida. Cierra sesión y vuelve a entrar."],
  [/fetch|network|timeout/i, "Sin conexión con el servidor"],
];

/** Nunca muestra el error crudo: puede traer direcciones o detalles internos. */
export function userMessage(raw: string): string {
  return KNOWN.find(([pattern]) => pattern.test(raw))?.[1] ?? "Ocurrió un error inesperado";
}
