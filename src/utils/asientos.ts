// Reglas de asientos compartidas por el mapa, las vistas y el store.

/** Forma del avión que entrega GET /reservas/{id}/tramos/{tramoId}/asientos. */
export interface GeometriaMapa {
  columnas: string[]
  /** Columnas después de las cuales hay pasillo (p. ej. ["C"] en un 3-3). */
  pasillosDespuesDe: string[]
}

const PATRON = /^(\d+)([A-Za-z])$/

function separar(codigo: string): { fila: number; letra: string } | null {
  const partes = PATRON.exec(codigo)
  if (!partes) return null
  return { fila: Number(partes[1]), letra: (partes[2] ?? '').toUpperCase() }
}

/** Misma fila, columnas vecinas y sin pasillo de por medio. */
export function sonContiguos(a: string, b: string, geometria: GeometriaMapa): boolean {
  const x = separar(a)
  const y = separar(b)
  if (!x || !y || x.fila !== y.fila) return false
  const i = geometria.columnas.indexOf(x.letra)
  const j = geometria.columnas.indexOf(y.letra)
  if (i === -1 || j === -1 || Math.abs(i - j) !== 1) return false
  const izquierda = geometria.columnas[Math.min(i, j)] ?? ''
  return !geometria.pasillosDespuesDe.includes(izquierda)
}
