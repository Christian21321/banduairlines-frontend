// Utilidades de formato para el flujo de reserva (todo en es-CL).

const formatoClp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})

/** 172600 → "$172.600" */
export function formatearPeso(monto: number): string {
  return formatoClp.format(monto).replace(/\s/g, '').replace('CLP', '$')
}

/** 172600 → "CLP $172.600" */
export function formatearClp(monto: number): string {
  return `CLP ${formatearPeso(monto)}`
}

/** "2026-10-14T07:15:00" → "07:15" */
export function formatearHora(iso: string): string {
  return iso.slice(11, 16)
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

function partesFecha(iso: string): Date {
  const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number)
  return new Date(anio ?? 1970, (mes ?? 1) - 1, dia ?? 1)
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** "2026-10-14T07:15:00" → "Miércoles 14 de octubre de 2026" */
export function formatearFechaLarga(iso: string): string {
  const fecha = partesFecha(iso)
  const dia = DIAS[fecha.getDay()] ?? ''
  return `${capitalizar(dia)} ${fecha.getDate()} de ${MESES[fecha.getMonth()]} de ${fecha.getFullYear()}`
}

/** "2026-10-14T07:15:00" → "Mié 14 oct" */
export function formatearFechaCorta(iso: string): string {
  const fecha = partesFecha(iso)
  const dia = capitalizar((DIAS[fecha.getDay()] ?? '').slice(0, 3))
  return `${dia} ${fecha.getDate()} ${(MESES[fecha.getMonth()] ?? '').slice(0, 3)}`
}

/** 105 → "1 h 45 min" */
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  if (horas === 0) return `${resto} min`
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`
}

/** "Camila Rojas" → "CR" */
export function iniciales(nombres: string, apellidos: string): string {
  const a = nombres.trim().charAt(0)
  const b = apellidos.trim().charAt(0)
  return (a + b).toUpperCase() || '?'
}

/** 0 → "00:00", 1188 → "19:48" */
export function formatearCuentaRegresiva(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos))
  const m = String(Math.floor(total / 60)).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return `${m}:${s}`
}

/** { adultos: 2, ninos: 1, bebes: 0 } → "2 adultos + 1 niño" */
export function textoPasajeros(c: { adultos: number; ninos: number; bebes: number }): string {
  const partes: string[] = []
  if (c.adultos > 0) partes.push(`${c.adultos} ${c.adultos === 1 ? 'adulto' : 'adultos'}`)
  if (c.ninos > 0) partes.push(`${c.ninos} ${c.ninos === 1 ? 'niño' : 'niños'}`)
  if (c.bebes > 0) partes.push(`${c.bebes} ${c.bebes === 1 ? 'bebé' : 'bebés'}`)
  return partes.join(' + ')
}

/** Minutos entre dos fechas ISO sin zona (hora local de cada aeropuerto: es solo una aproximación). */
export function minutosEntre(desde: string, hasta: string): number {
  const ms = Date.parse(hasta) - Date.parse(desde)
  return Number.isNaN(ms) ? 0 : Math.max(0, Math.round(ms / 60000))
}
