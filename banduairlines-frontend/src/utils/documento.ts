// Validaciones de documento y edad para el formulario de pasajeros.

/** Deja solo dígitos y K, sin puntos ni guion. */
export function limpiarRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase()
}

/** "184562376" → "18.456.237-6" */
export function formatearRut(rut: string): string {
  const limpio = limpiarRut(rut)
  if (limpio.length < 2) return limpio
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`
}

/** Valida el dígito verificador (módulo 11). */
export function rutValido(rut: string): boolean {
  const limpio = limpiarRut(rut)
  if (limpio.length < 2) return false
  const cuerpo = limpio.slice(0, -1)
  const dv = limpio.slice(-1)
  if (!/^\d+$/.test(cuerpo)) return false

  let suma = 0
  let factor = 2
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo.charAt(i)) * factor
    factor = factor === 7 ? 2 : factor + 1
  }
  const resto = 11 - (suma % 11)
  const esperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto)
  return dv === esperado
}

/** Edad cumplida en `referencia` (yyyy-mm-dd o ISO). Devuelve null si la fecha no es válida. */
export function edadEn(fechaNacimiento: string, referencia: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNacimiento)) return null
  const [an, mn, dn] = fechaNacimiento.split('-').map(Number)
  const [ar, mr, dr] = referencia.slice(0, 10).split('-').map(Number)
  if (!an || !mn || !dn || !ar || !mr || !dr) return null
  let edad = ar - an
  if (mr < mn || (mr === mn && dr < dn)) edad--
  return edad >= 0 ? edad : null
}

/** Misma regla del backend: ADULTO desde 12 años, NINO de 2 a 11, BEBE menor de 2. */
export function tipoSegunEdad(edad: number): 'ADULTO' | 'NINO' | 'BEBE' {
  if (edad >= 12) return 'ADULTO'
  return edad >= 2 ? 'NINO' : 'BEBE'
}
