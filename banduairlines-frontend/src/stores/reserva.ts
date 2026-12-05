import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'

import { ErrorApi } from '@/api/http'
import { reservaApi } from '@/api/reserva'
import type { Usuario } from '@/types/api'
import type {
  AsientoMapa,
  CatalogoServicios,
  Contacto,
  PagoIniciado,
  PasajeroForm,
  Reserva,
  SeleccionAsiento,
  SeleccionVuelo,
  ServicioContratado,
  ServicioDisponible,
  SolicitudPasajero,
  Total,
  TipoPasajero,
} from '@/types/reserva'

const CLAVE = 'bandu.reserva.borrador'
const CLAVE_TOKEN = 'bandu.reserva.token.'
const ESPERA_GUARDADO_MS = 400

interface Borrador {
  reservaId: number | null
  compraToken: string | null
  seleccion: SeleccionVuelo | null
  reserva: Reserva | null
  pasajeros: PasajeroForm[]
  contacto: Contacto
  catalogo: CatalogoServicios | null
  expiraEn: number | null
  pasoMaximo: number
  cuentaAsociada: boolean
}

function borradorVacio(): Borrador {
  return {
    reservaId: null,
    compraToken: null,
    seleccion: null,
    reserva: null,
    pasajeros: [],
    contacto: { correo: '', telefono: '' },
    catalogo: null,
    expiraEn: null,
    pasoMaximo: 0,
    cuentaAsociada: false,
  }
}

function leerBorrador(): Borrador {
  const crudo = sessionStorage.getItem(CLAVE)
  if (!crudo) return borradorVacio()
  try {
    const borrador = { ...borradorVacio(), ...(JSON.parse(crudo) as Partial<Borrador>) }
    // Una retención vencida no se puede reanudar.
    if (borrador.expiraEn !== null && borrador.expiraEn < Date.now()) {
      sessionStorage.removeItem(CLAVE)
      return borradorVacio()
    }
    return borrador
  } catch {
    sessionStorage.removeItem(CLAVE)
    return borradorVacio()
  }
}

/** El token de una compra de invitado sobrevive a la ida y vuelta a la pasarela de pago. */
export function leerTokenCompra(reservaId: number): string | null {
  return sessionStorage.getItem(CLAVE_TOKEN + reservaId)
}

function parsearFecha(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

function formularioVacio(ref: string, tipo: TipoPasajero): PasajeroForm {
  return {
    ref,
    tipo,
    nombres: '',
    apellidos: '',
    fechaNacimiento: '',
    tipoDocumento: 'RUT',
    numeroDocumento: '',
    refResponsable: null,
    pasajeroId: null,
    asientos: {},
    servicios: {},
  }
}

export const useReservaStore = defineStore('reserva', () => {
  const inicial = leerBorrador()

  const reservaId = ref<number | null>(inicial.reservaId)
  const compraToken = ref<string | null>(inicial.compraToken)
  const seleccion = ref<SeleccionVuelo | null>(inicial.seleccion)
  const reserva = ref<Reserva | null>(inicial.reserva)
  const pasajeros = ref<PasajeroForm[]>(inicial.pasajeros)
  const contacto = ref<Contacto>(inicial.contacto)
  const catalogo = ref<CatalogoServicios | null>(inicial.catalogo)
  /** Epoch en ms hasta cuando el backend retiene la compra. */
  const expiraEn = ref<number | null>(inicial.expiraEn)
  /** Último paso completado (0 = ninguno). El paso N solo se abre si N <= pasoMaximo + 1. */
  const pasoMaximo = ref(inicial.pasoMaximo)
  const cuentaAsociada = ref(inicial.cuentaAsociada)
  const guardandoServicios = ref(false)

  watch(
    [reservaId, compraToken, seleccion, reserva, pasajeros, contacto, catalogo, expiraEn, pasoMaximo, cuentaAsociada],
    () => {
      if (reservaId.value === null) {
        sessionStorage.removeItem(CLAVE)
        return
      }
      const borrador: Borrador = {
        reservaId: reservaId.value,
        compraToken: compraToken.value,
        seleccion: seleccion.value,
        reserva: reserva.value,
        pasajeros: pasajeros.value,
        contacto: contacto.value,
        catalogo: catalogo.value,
        expiraEn: expiraEn.value,
        pasoMaximo: pasoMaximo.value,
        cuentaAsociada: cuentaAsociada.value,
      }
      sessionStorage.setItem(CLAVE, JSON.stringify(borrador))
    },
    { deep: true },
  )

  // ---- Derivados -----------------------------------------------------------------------

  const hayReserva = computed(() => reservaId.value !== null && reserva.value !== null)
  const tramos = computed(() => reserva.value?.itinerario ?? [])
  const total = computed<Total | null>(() => reserva.value?.total ?? null)
  const promocion = computed(() => reserva.value?.promocion ?? null)

  const tieneAsientos = computed(() => pasajeros.value.some((p) => Object.keys(p.asientos).length > 0))
  const tieneServicios = computed(() =>
    pasajeros.value.some((p) => Object.values(p.servicios).some((n) => n > 0)),
  )

  /** Quienes ocupan asiento y pueden contratar servicios: todos menos los bebés. */
  const conAsiento = computed(() => pasajeros.value.filter((p) => p.tipo !== 'BEBE'))

  function indiceDe(ref: string | null): number {
    return pasajeros.value.findIndex((p) => p.ref === ref)
  }

  function nombreDe(indice: number): string {
    const p = pasajeros.value[indice]
    if (!p) return ''
    return `${p.nombres} ${p.apellidos}`.trim() || `Pasajero ${indice + 1}`
  }

  /** "Camila Rojas": primer nombre + primer apellido. */
  function nombreCorto(indice: number): string {
    const p = pasajeros.value[indice]
    if (!p) return ''
    const corto = `${p.nombres.split(' ')[0] ?? ''} ${p.apellidos.split(' ')[0] ?? ''}`.trim()
    return corto || `Pasajero ${indice + 1}`
  }

  function puedeAcceder(paso: number): boolean {
    return hayReserva.value && paso <= pasoMaximo.value + 1
  }

  function marcarPaso(paso: number): void {
    if (paso > pasoMaximo.value) pasoMaximo.value = paso
  }

  // ---- Sincronización con el backend ----------------------------------------------------

  /** Deja el estado local igual al de la reserva del servidor (asientos, servicios, total…). */
  function sincronizar(r: Reserva): void {
    reserva.value = r
    expiraEn.value = parsearFecha(r.expiraEn) ?? expiraEn.value
    if (r.contacto && !contacto.value.correo) {
      contacto.value = { correo: r.contacto.correo, telefono: r.contacto.telefono ?? '' }
    }
    if (!r.pasajerosRegistrados) return

    // GET no devuelve `ref`: el backend empareja por orden dentro de cada tipo, igual que aquí.
    const usados: Record<string, number> = {}
    for (const form of pasajeros.value) {
      const delTipo = r.pasajeros.filter((p) => p.tipo === form.tipo)
      const n = usados[form.tipo] ?? 0
      usados[form.tipo] = n + 1
      form.pasajeroId = delTipo[n]?.pasajeroId ?? form.pasajeroId
    }
    for (const form of pasajeros.value) {
      form.asientos = {}
      form.servicios = {}
      for (const a of r.asientos) {
        if (a.pasajeroId === form.pasajeroId && a.asiento) form.asientos[a.tramoId] = a.asiento
      }
      for (const s of r.servicios) {
        if (s.pasajeroId === form.pasajeroId) {
          const clave = String(s.servicioId)
          form.servicios[clave] = Math.max(form.servicios[clave] ?? 0, s.cantidad)
        }
      }
    }
  }

  async function refrescar(): Promise<void> {
    if (reservaId.value === null) return
    sincronizar(await reservaApi.obtener(reservaId.value, compraToken.value))
  }

  // ---- Inicio de la compra --------------------------------------------------------------

  /** Crea la reserva (retiene la selección) a partir de lo que eligió el pasajero en Búsqueda. */
  async function iniciar(elegido: SeleccionVuelo): Promise<void> {
    reiniciar()
    const { ciudades: _ciudades, ...solicitud } = elegido
    const creada = await reservaApi.crear(solicitud)
    if (creada.compraToken) sessionStorage.setItem(CLAVE_TOKEN + creada.reservaId, creada.compraToken)

    reservaId.value = creada.reservaId
    compraToken.value = creada.compraToken
    seleccion.value = elegido
    expiraEn.value = parsearFecha(creada.expiraEn)

    const { adultos, ninos, bebes } = elegido.cantidadPasajeros
    const tipos: TipoPasajero[] = [
      ...Array<TipoPasajero>(adultos).fill('ADULTO'),
      ...Array<TipoPasajero>(ninos).fill('NINO'),
      ...Array<TipoPasajero>(bebes).fill('BEBE'),
    ]
    pasajeros.value = tipos.map((tipo, i) => formularioVacio(`p${i + 1}`, tipo))

    const completa = await reservaApi.obtener(creada.reservaId, creada.compraToken)
    sincronizar(completa)
    catalogo.value = await reservaApi.obtenerServicios(creada.reservaId, creada.compraToken)
  }

  /** "Tus datos se completan solos": con sesión iniciada se parte con los datos de la cuenta. */
  function precargarDesdeCuenta(usuario: Usuario): void {
    const primero = pasajeros.value[0]
    if (primero && primero.tipo === 'ADULTO' && !primero.nombres && !primero.apellidos) {
      primero.nombres = usuario.nombres
      primero.apellidos = usuario.apellidos
    }
    if (!contacto.value.correo) contacto.value.correo = usuario.correo
  }

  /**
   * Si la compra se partió como invitado y luego el pasajero inició sesión, la vincula a su cuenta
   * (contrato 16) para que quede en Mis Viajes. Es silencioso: no impide seguir comprando.
   */
  async function asociarCuentaSiCorresponde(): Promise<void> {
    if (reservaId.value === null || !compraToken.value || cuentaAsociada.value) return
    try {
      await reservaApi.asociarCuenta(reservaId.value, compraToken.value)
      cuentaAsociada.value = true
    } catch (causa) {
      if (!(causa instanceof ErrorApi)) throw causa
      // YA_ASOCIADA: nada que hacer. Otros errores (sin permiso, etc.) no deben frenar la compra.
      if (causa.code === 'YA_ASOCIADA') cuentaAsociada.value = true
    }
  }

  function reiniciar(): void {
    clearTimeout(temporizadorGuardado)
    temporizadorGuardado = undefined
    const vacio = borradorVacio()
    reservaId.value = vacio.reservaId
    compraToken.value = vacio.compraToken
    seleccion.value = vacio.seleccion
    reserva.value = vacio.reserva
    pasajeros.value = vacio.pasajeros
    contacto.value = vacio.contacto
    catalogo.value = vacio.catalogo
    expiraEn.value = vacio.expiraEn
    pasoMaximo.value = vacio.pasoMaximo
    cuentaAsociada.value = vacio.cuentaAsociada
  }

  /** Abandona la compra en el servidor (libera asientos) y limpia el estado local. */
  async function abandonar(): Promise<void> {
    const id = reservaId.value
    const token = compraToken.value
    reiniciar()
    if (id === null) return
    try {
      await reservaApi.cancelar(id, token)
    } catch {
      // Si ya venció o no se pudo cancelar, el backend la libera por expiración.
    }
  }

  // ---- Paso 1: pasajeros y contacto -----------------------------------------------------

  function aSolicitud(p: PasajeroForm): SolicitudPasajero {
    return {
      ref: p.ref,
      tipo: p.tipo,
      nombres: p.nombres.trim(),
      apellidos: p.apellidos.trim(),
      fechaNacimiento: p.fechaNacimiento,
      tipoDocumento: p.tipoDocumento,
      numeroDocumento: p.numeroDocumento.trim(),
      ...(p.tipo !== 'ADULTO' && p.refResponsable ? { adultoResponsableRef: p.refResponsable } : {}),
    }
  }

  async function guardarPasajeros(): Promise<void> {
    if (reservaId.value === null) return
    const respuesta = await reservaApi.registrarPasajeros(
      reservaId.value,
      compraToken.value,
      pasajeros.value.map(aSolicitud),
    )
    for (const registrado of respuesta.pasajeros) {
      const form = pasajeros.value.find((p) => p.ref === registrado.ref)
      if (form) form.pasajeroId = registrado.pasajeroId
    }
    await reservaApi.registrarContacto(reservaId.value, compraToken.value, {
      correo: contacto.value.correo.trim(),
      telefono: contacto.value.telefono.trim(),
    })
    // Si cambió el adulto responsable de un menor, el backend libera su asiento: traemos el estado real.
    await refrescar()
    marcarPaso(1)
  }

  // ---- Paso 2: asientos -----------------------------------------------------------------

  function aplicarAsignaciones(asignaciones: { pasajeroId: number; tramoId: number; asiento: string | null }[]): void {
    for (const a of asignaciones) {
      const form = pasajeros.value.find((p) => p.pasajeroId === a.pasajeroId)
      if (!form) continue
      if (a.asiento) form.asientos[a.tramoId] = a.asiento
      else delete form.asientos[a.tramoId]
    }
  }

  /**
   * Elige (o libera, con null) el asiento de un pasajero en un tramo y lo bloquea en el servidor.
   * Si es un adulto y sus niños quedan separados, los libera en la misma operación.
   * Devuelve los índices de los pasajeros que quedaron sin asiento por esa razón.
   */
  async function elegirAsiento(
    indice: number,
    tramoId: number,
    asiento: AsientoMapa | null,
    contiguos: (a: string, b: string) => boolean,
  ): Promise<number[]> {
    const p = pasajeros.value[indice]
    if (!p || p.pasajeroId === null || reservaId.value === null) return []

    const selecciones: SeleccionAsiento[] = [
      { pasajeroId: p.pasajeroId, tramoId, asiento: asiento?.codigo ?? null },
    ]
    const liberados: number[] = []
    if (p.tipo === 'ADULTO') {
      pasajeros.value.forEach((otro, i) => {
        const asientoOtro = otro.asientos[tramoId]
        if (otro.tipo !== 'NINO' || otro.refResponsable !== p.ref || !asientoOtro || otro.pasajeroId === null) return
        if (!asiento || !contiguos(asiento.codigo, asientoOtro)) {
          selecciones.push({ pasajeroId: otro.pasajeroId, tramoId, asiento: null })
          liberados.push(i)
        }
      })
    }

    const respuesta = await reservaApi.seleccionarAsientos(reservaId.value, compraToken.value, selecciones)
    aplicarAsignaciones(respuesta.asignaciones)
    if (reserva.value) reserva.value = { ...reserva.value, total: respuesta.total }
    expiraEn.value = parsearFecha(respuesta.expiraEn) ?? expiraEn.value
    return liberados
  }

  function marcarAsientosListos(): void {
    marcarPaso(2)
  }

  // ---- Paso 3: equipaje y servicios -----------------------------------------------------

  let temporizadorGuardado: ReturnType<typeof setTimeout> | undefined
  let cola: Promise<void> = Promise.resolve()
  let hayCambiosSinGuardar = false

  async function guardarServiciosAhora(): Promise<void> {
    if (reservaId.value === null) return
    const id = reservaId.value
    const items: ServicioContratado[] = []
    for (const p of pasajeros.value) {
      if (p.pasajeroId === null) continue
      for (const [servicioId, cantidad] of Object.entries(p.servicios)) {
        if (cantidad <= 0) continue
        for (const tramo of tramos.value) {
          items.push({ servicioId, pasajeroId: p.pasajeroId, tramoId: tramo.tramoId, cantidad })
        }
      }
    }
    const respuesta = await reservaApi.contratarServicios(id, compraToken.value, items)
    if (reserva.value) reserva.value = { ...reserva.value, total: respuesta.total }
  }

  /** Guarda en orden: nunca dos PUT /servicios a la vez, y siempre gana el último estado. */
  function encolarGuardado(): Promise<void> {
    hayCambiosSinGuardar = false
    guardandoServicios.value = true
    const trabajo = cola.then(guardarServiciosAhora)
    cola = trabajo.catch(() => {})
    return trabajo.finally(() => {
      if (!hayCambiosSinGuardar) guardandoServicios.value = false
    })
  }

  function cambiarCantidad(indice: number, servicio: ServicioDisponible, delta: number): void {
    const p = pasajeros.value[indice]
    if (!p) return
    const actual = p.servicios[servicio.servicioId] ?? 0
    const nueva = Math.min(servicio.maximoPorPasajero, Math.max(0, actual + delta))
    if (nueva === actual) return
    if (nueva === 0) delete p.servicios[servicio.servicioId]
    else p.servicios[servicio.servicioId] = nueva

    hayCambiosSinGuardar = true
    guardandoServicios.value = true
    clearTimeout(temporizadorGuardado)
    temporizadorGuardado = setTimeout(() => {
      temporizadorGuardado = undefined
      void encolarGuardado().catch(() => {})
    }, ESPERA_GUARDADO_MS)
  }

  /** Antes de avanzar: guarda lo pendiente y espera a que termine. Lanza ErrorApi si falla. */
  async function guardarServicios(): Promise<void> {
    if (temporizadorGuardado !== undefined) {
      clearTimeout(temporizadorGuardado)
      temporizadorGuardado = undefined
      await encolarGuardado()
    } else {
      await cola
      if (hayCambiosSinGuardar) await encolarGuardado()
    }
    marcarPaso(3)
  }

  // ---- Paso 4: resumen y pago -----------------------------------------------------------

  async function aplicarPromocion(codigo: string): Promise<void> {
    if (reservaId.value === null || !reserva.value) return
    const respuesta = await reservaApi.aplicarPromocion(reservaId.value, compraToken.value, codigo.trim())
    reserva.value = {
      ...reserva.value,
      promocion: {
        codigo: respuesta.promocion.codigo,
        tipoDescuento: respuesta.promocion.tipoDescuento,
        valor: respuesta.promocion.valor,
        vigenteHasta: respuesta.promocion.vigenteHasta,
      },
      total: respuesta.total,
    }
  }

  async function quitarPromocion(): Promise<void> {
    if (reservaId.value === null || !reserva.value) return
    const respuesta = await reservaApi.quitarPromocion(reservaId.value, compraToken.value)
    reserva.value = { ...reserva.value, promocion: null, total: respuesta.total }
  }

  async function iniciarPago(totalEsperado: number): Promise<PagoIniciado> {
    if (reservaId.value === null) throw new Error('Reserva no iniciada')
    return reservaApi.iniciarPago(reservaId.value, compraToken.value, totalEsperado)
  }

  return {
    reservaId,
    compraToken,
    seleccion,
    reserva,
    pasajeros,
    contacto,
    catalogo,
    expiraEn,
    pasoMaximo,
    guardandoServicios,
    hayReserva,
    tramos,
    total,
    promocion,
    tieneAsientos,
    tieneServicios,
    conAsiento,
    indiceDe,
    nombreDe,
    nombreCorto,
    puedeAcceder,
    refrescar,
    iniciar,
    precargarDesdeCuenta,
    asociarCuentaSiCorresponde,
    reiniciar,
    abandonar,
    guardarPasajeros,
    elegirAsiento,
    marcarAsientosListos,
    cambiarCantidad,
    guardarServicios,
    aplicarPromocion,
    quitarPromocion,
    iniciarPago,
  }
})
