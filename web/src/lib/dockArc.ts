// Geometría del menú en arco del «+» (la misma que AppDock.kt en Android): opciones de 160° (izquierda) a 20° (derecha).
const ARC_START_DEG = 160;
const ARC_END_DEG = 20;
/** Distancia máxima del dedo al centro de una opción para considerarla elegida al deslizar. */
export const HOVER_REACH = 46;

export interface Point {
  x: number;
  y: number;
}

/** Posición (x a la derecha, y hacia abajo) de cada opción respecto al centro del «+». */
export function arcOffsets(count: number, radius: number): Point[] {
  const step = count > 1 ? (ARC_START_DEG - ARC_END_DEG) / (count - 1) : 0;
  return Array.from({ length: count }, (_, i) => {
    const angle = ((ARC_START_DEG - step * i) * Math.PI) / 180;
    return { x: radius * Math.cos(angle), y: -radius * Math.sin(angle) };
  });
}

/** Radio que cabe en pantallas angostas: 150 como Android, menos si el ancho no alcanza. */
export function arcRadius(viewportWidth: number): number {
  return Math.min(150, (viewportWidth / 2 - 38) / Math.cos((ARC_END_DEG * Math.PI) / 180));
}

/** Índice de la opción más cercana al punto, o null si ninguna está al alcance. */
export function nearestIndex(centers: Point[], point: Point, reach = HOVER_REACH): number | null {
  let best: number | null = null;
  let bestDistance = reach;
  centers.forEach((c, i) => {
    const distance = Math.hypot(c.x - point.x, c.y - point.y);
    if (distance <= bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
