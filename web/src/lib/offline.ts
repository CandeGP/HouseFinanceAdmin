// Modo sin conexión: se guarda lo último que se vio para poder abrirlo sin red, y los gastos nuevos
// capturados sin red esperan en una cola que se envía al volver la conexión.
// shortcut: todo vive en localStorage (~5 MB y sin cifrar en el dispositivo); migrar a IndexedDB si el hogar crece.

const SNAPSHOT_KEY = "offline_snapshot";
const QUEUE_KEY = "offline_queue";

export interface QueuedExpense {
  queuedAt: number;
  row: Record<string, unknown>;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

function read<T>(s: Store | null, key: string): T | null {
  try {
    const raw = s?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(s: Store | null, key: string, value: unknown): boolean {
  try {
    s?.setItem(key, JSON.stringify(value));
    return Boolean(s);
  } catch {
    return false; // cuota llena: se sigue sin copia local
  }
}

export const saveSnapshot = <T>(uid: string, data: T, s: Store | null = store()) => write(s, SNAPSHOT_KEY, { uid, data });

/** Lo último que se vio, solo si es de la misma persona. */
export function loadSnapshot<T>(uid: string, s: Store | null = store()): T | null {
  const snap = read<{ uid: string; data: T }>(s, SNAPSHOT_KEY);
  return snap?.uid === uid ? snap.data : null;
}

export const queuedExpenses = (s: Store | null = store()): QueuedExpense[] => read<QueuedExpense[]>(s, QUEUE_KEY) ?? [];

/** Guarda un gasto para enviarlo después; falla (false) si no hay dónde guardarlo, y entonces no hay que decir "guardado". */
export function queueExpense(row: Record<string, unknown>, now = Date.now(), s: Store | null = store()): boolean {
  return write(s, QUEUE_KEY, [...queuedExpenses(s), { queuedAt: now, row }]);
}

let flushing = false;

/** Envía la cola en orden; lo que falla se queda para el próximo intento. Devuelve cuántos se enviaron. */
export async function flushQueue(send: (row: Record<string, unknown>) => Promise<boolean>, s: Store | null = store()): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  try {
    const kept: QueuedExpense[] = [];
    let sent = 0;
    for (const item of queuedExpenses(s)) {
      if (kept.length === 0 && (await send(item.row).catch(() => false))) sent += 1;
      else kept.push(item); // tras un fallo se conserva el orden de los demás
    }
    if (kept.length === 0) s?.removeItem(QUEUE_KEY);
    else write(s, QUEUE_KEY, kept);
    return sent;
  } finally {
    flushing = false;
  }
}

/** Al cerrar sesión no debe quedar nada de esta persona en el dispositivo. */
export function clearOffline(s: Store | null = store()) {
  s?.removeItem(SNAPSHOT_KEY);
  s?.removeItem(QUEUE_KEY);
}
