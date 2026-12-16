// Saca el texto de un PDF en el dispositivo (nada sale de él en este paso), renglón por renglón.

export interface TextItem { str: string; x: number; y: number; width: number }

const SAME_ROW = 3; // puntos de diferencia vertical que siguen siendo el mismo renglón
const WORD_GAP = 1;

/** Ordena los fragmentos como se leen y los une, igual que PDFBox con sortByPosition en Android. */
export function linesFromItems(items: TextItem[]): string {
  const rows: { y: number; items: TextItem[] }[] = [];
  for (const item of [...items].filter((i) => i.str.trim()).sort((a, b) => b.y - a.y)) {
    const row = rows[rows.length - 1];
    if (row && row.y - item.y <= SAME_ROW) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows
    .map((row) => {
      let line = "";
      let end = 0;
      for (const item of row.items.sort((a, b) => a.x - b.x)) {
        line += (line && item.x - end > WORD_GAP && !line.endsWith(" ") ? " " : "") + item.str;
        end = item.x + item.width;
      }
      return line.trim();
    })
    .join("\n");
}

export async function extractPdfText(file: File): Promise<string> {
  // La versión «legacy» funciona en Safari de iPhone menos recientes.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let n = 1; n <= document.numPages; n++) {
      const content = await (await document.getPage(n)).getTextContent();
      pages.push(linesFromItems(content.items.flatMap((i) =>
        "str" in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width }] : [])));
    }
    return pages.join("\n");
  } finally {
    await task.destroy();
  }
}
