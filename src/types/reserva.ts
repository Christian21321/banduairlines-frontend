// Tipos del módulo RESERVA: espejo de com.banduairlines.dto.reserva (backend) + tipos propios del front.

export type TipoPasajero = 'ADULTO' | 'NINO' | 'BEBE'
export type TipoDocumento = 'RUT' | 'PASAPORTE' | 'OTRO'
export type ClaseCabina = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS'
export type Sentido = 'IDA' | 'VUELTA'
export type EstadoReserva = 'PENDIENTE_PAGO' | 'CONFIRMADA' | 'CANCELADA'

// ---- Respuestas del backend ---------------------------------------------------------------

export interface LineaTotal {
  /** TARIFA | ASIENTOS | EQUIPAJE | SERVICIOS | DESCUENTO (este último con monto negativo). */
  concepto: string
  descripcion: string
  montoCLP: number
}

export interface Total {
  lineas: LineaTotal[]
  descuentoCLP: number
  totalCLP: number
  moneda: string
}

export interface ReservaCreada {
  reservaId: number
  codigoReserva: string
  estado: EstadoReserva
  /** Solo en compras de invitado: se envía como X-Compra-Token en las demás llamadas. */
  compraToken: string | null
  expiraEn: string
  total: Total
}

export interface TramoReserva {
  tramoId: number
  orden: number
  sentido: Sentido
  codigoVuelo: string
  origen: string // código IATA
  destino: string
  salidaProgramada: string // LocalDateTime, hora local del aeropuerto
  llegadaProgramada: string
  cabina: ClaseCabina
  estadoVuelo: string
}

export interface PasajeroRegistrado {
  pasajeroId: number
  ref: string | null
  tipo: TipoPasajero
  nombres: string
  apellidos: string
  fechaNacimiento: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  adultoResponsableId: number | null
}

export interface AsignacionReserva {
  pasajeroId: number
  tramoId: number
  asiento: string | null
}

export interface ServicioReserva {
  servicioId: number
  pasajeroId: number
  tramoId: number
  nombre: string
  cantidad: number
  subtotalCLP: number
}

export interface Reserva {
  reservaId: number
  codigoReserva: string
  estado: EstadoReserva
  expiraEn: string | null
  pack: string
  cantidadPasajeros: { adultos: number; ninos: number; bebes: number }
  itinerario: TramoReserva[]
  pasajerosRegistrados: boolean
  pasajeros: PasajeroRegistrado[]
  asientos: AsignacionReserva[]
  servicios: ServicioReserva[]
  promocion: { codigo: string; tipoDescuento: string; valor: number; vigenteHasta: string } | null
  contacto: { correo: string; telefono: string | null } | null
  total: Total
}

export interface AsientoMapa {
  codigo: string
  columna: string
  categoria: 'ESTANDAR' | 'PREFERENTE'
  /** SELECCIONADO = tomado por esta misma reserva. */
  estado: 'DISPONIBLE' | 'SELECCIONADO' | 'NO_DISPONIBLE'
  precioCLP: number
  incluidoEnPack: boolean
}

export interface FilaMapa {
  numero: number
  cabina: ClaseCabina
  asientos: AsientoMapa[]
}

export interface MapaAsientos {
  tramoId: number
  cabina: ClaseCabina
  columnas: string[]
  pasillosDespuesDe: string[]
  filas: FilaMapa[]
}

export interface AsignacionAsiento {
  pasajeroId: number
  tramoId: number
  asiento: string | null
  precioCLP: number
}

export interface AsientosAsignados {
  asignaciones: AsignacionAsiento[]
  expiraEn: string | null
  total: Total
}

export interface ServicioIncluido {
  /** ARTICULO_PERSONAL | EQUIPAJE_CABINA | EQUIPAJE_BODEGA */
  tipo: string
  cantidad: number
  descripcion: string
}

export interface ServicioDisponible {
  servicioId: string
  nombre: string
  /** EQUIPAJE | EMBARQUE_PRIORITARIO | OTRO */
  categoria: string
  precioCLP: number
  porTramo: boolean
  maximoPorPasajero: number
}

export interface CatalogoServicios {
  incluidos: ServicioIncluido[]
  disponibles: ServicioDisponible[]
}

export interface PromocionAplicada {
  promocion: {
    codigo: string
    tipoDescuento: string
    valor: number
    descuentoCLP: number
    vigenteHasta: string
  }
  total: Total
}

export interface PagoIniciado {
  reservaId: number
  codigoReserva: string
  estado: EstadoReserva
  pagoId: string
  /** URL de la pasarela; null mientras PAGOS no entregue su integración con Flow. */
  urlPago: string | null
  montoCLP: number
  expiraEn: string | null
}

// ---- Solicitudes --------------------------------------------------------------------------

export interface CantidadPasajeros {
  adultos: number
  ninos: number
  bebes: number
}

export interface SolicitudCrearReserva {
  alternativaId?: string
  tramos: { tramoId: number; cabina: ClaseCabina; sentido?: Sentido }[]
  pack: string
  cantidadPasajeros: CantidadPasajeros
}

export interface SolicitudPasajero {
  ref: string
  tipo: TipoPasajero
  nombres: string
  apellidos: string
  fechaNacimiento: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  adultoResponsableRef?: string
}

export interface SeleccionAsiento {
  pasajeroId: number
  tramoId: number
  /** null libera el asiento. */
  asiento: string | null
}

export interface ServicioContratado {
  servicioId: string
  pasajeroId: number
  tramoId: number
  cantidad: number
}

// ---- Tipos propios del front --------------------------------------------------------------

/** Lo que el módulo de Búsqueda entrega al elegir un vuelo; es el cuerpo de POST /reservas. */
export interface SeleccionVuelo extends SolicitudCrearReserva {
  /** Ciudades por código IATA, si Búsqueda las conoce ("SCL" → "Santiago"). */
  ciudades?: Record<string, string>
}

export interface PasajeroForm {
  /** Identificador estable en el formulario ("p1", "p2"…); es la `ref` del backend. */
  ref: string
  tipo: TipoPasajero
  nombres: string
  apellidos: string
  fechaNacimiento: string // yyyy-mm-dd
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  /** `ref` del adulto responsable (niños y bebés). */
  refResponsable: string | null
  /** Se conoce después de PUT /pasajeros. */
  pasajeroId: number | null
  /** tramoId → código de asiento */
  asientos: Record<number, string>
  /** servicioId → cantidad (se aplica a cada tramo) */
  servicios: Record<string, number>
}

export interface Contacto {
  correo: string
  telefono: string
}
