import type { ClaseCabina, Sentido, SeleccionVuelo } from '@/types/reserva'

const CABINAS: ClaseCabina[] = ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS']
const SENTIDOS: Sentido[] = ['IDA', 'VUELTA']

function entero(valor: unknown, porDefecto = 0): number {
  const n = Number(Array.isArray(valor) ? valor[0] : valor)
  return Number.isInteger(n) && n >= 0 ? n : porDefecto
}

function texto(valor: unknown): string | undefined {
  const v = Array.isArray(valor) ? valor[0] : valor
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

/**
 * Entrada al flujo por URL (el módulo de Búsqueda puede navegar así en vez de llamar al store):
 *
 *   /reserva/vuelo?tramos=12:ECONOMY,15:ECONOMY:VUELTA&pack=Light&adultos=2&ninos=1&bebes=0
 *
 * `tramos` = lista de `tramoId:CABINA[:SENTIDO]` (tramoId es el id del vuelo). `alternativaId` es opcional.
 * Devuelve null si falta algo o no es válido.
 */
export function seleccionDesdeQuery(query: Record<string, unknown>): SeleccionVuelo | null {
  const pack = texto(query.pack)
  const crudoTramos = texto(query.tramos)
  if (!pack || !crudoTramos) return null

  const tramos: SeleccionVuelo['tramos'] = []
  for (const parte of crudoTramos.split(',')) {
    const [id, cabina, sentido] = parte.split(':')
    const tramoId = Number(id)
    if (!Number.isInteger(tramoId) || tramoId <= 0) return null
    if (!CABINAS.includes(cabina as ClaseCabina)) return null
    if (sentido !== undefined && !SENTIDOS.includes(sentido as Sentido)) return null
    tramos.push({
      tramoId,
      cabina: cabina as ClaseCabina,
      ...(sentido ? { sentido: sentido as Sentido } : {}),
    })
  }

  const cantidadPasajeros = {
    adultos: entero(query.adultos, 1),
    ninos: entero(query.ninos),
    bebes: entero(query.bebes),
  }
  if (cantidadPasajeros.adultos + cantidadPasajeros.ninos + cantidadPasajeros.bebes === 0) return null

  const alternativaId = texto(query.alternativaId)
  return { ...(alternativaId ? { alternativaId } : {}), tramos, pack, cantidadPasajeros }
}
