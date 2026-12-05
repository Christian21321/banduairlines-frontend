import type {
  AsientosAsignados,
  CatalogoServicios,
  Contacto,
  MapaAsientos,
  PagoIniciado,
  PasajeroRegistrado,
  PromocionAplicada,
  Reserva,
  ReservaCreada,
  SeleccionAsiento,
  ServicioContratado,
  SolicitudCrearReserva,
  SolicitudPasajero,
  Total,
} from '@/types/reserva'
import { api, descargarArchivo } from './http'

// Contratos de RESERVA (ReservaController y afines, /api/v1/reservas).
// Invitados: cada llamada lleva `X-Compra-Token` (lo entrega POST /reservas). Con sesión iniciada
// basta el JWT, que `http.ts` ya envía solo.

const CABECERA_TOKEN = 'X-Compra-Token'

function conToken(token: string | null): { headers?: Record<string, string> } {
  return token ? { headers: { [CABECERA_TOKEN]: token } } : {}
}

export const reservaApi = {
  /** 1. Crear la reserva y retener la selección. */
  crear: (solicitud: SolicitudCrearReserva) => api.post<ReservaCreada>('/reservas', solicitud),

  /** 2. Consultar una reserva completa. */
  obtener: (reservaId: number, token: string | null) =>
    api.get<Reserva>(`/reservas/${reservaId}`, conToken(token)),

  /** 3/12. Abandonar la compra. */
  cancelar: (reservaId: number, token: string | null) =>
    api.post<{ reservaId: number; codigoReserva: string; estado: string }>(
      `/reservas/${reservaId}/cancelacion`,
      undefined,
      conToken(token),
    ),

  /** 4. Datos de todos los pasajeros (reemplaza la lista completa). */
  registrarPasajeros: (reservaId: number, token: string | null, pasajeros: SolicitudPasajero[]) =>
    api.put<{ pasajeros: PasajeroRegistrado[] }>(
      `/reservas/${reservaId}/pasajeros`,
      { pasajeros },
      conToken(token),
    ),

  /** 5. Contacto de la compra. */
  registrarContacto: (reservaId: number, token: string | null, contacto: Contacto) =>
    api.put<{ correo: string; telefono: string }>(
      `/reservas/${reservaId}/contacto`,
      contacto,
      conToken(token),
    ),

  /** 6. Mapa de asientos de un tramo. */
  obtenerMapa: (reservaId: number, tramoId: number, token: string | null) =>
    api.get<MapaAsientos>(`/reservas/${reservaId}/tramos/${tramoId}/asientos`, conToken(token)),

  /** 6b. Elegir/liberar asientos (solo los que cambian). */
  seleccionarAsientos: (reservaId: number, token: string | null, selecciones: SeleccionAsiento[]) =>
    api.put<AsientosAsignados>(`/reservas/${reservaId}/asientos`, { selecciones }, conToken(token)),

  /** 7. Qué viene incluido y qué se puede agregar. */
  obtenerServicios: (reservaId: number, token: string | null) =>
    api.get<CatalogoServicios>(`/reservas/${reservaId}/servicios`, conToken(token)),

  /** 8. Contratar servicios (reemplaza la lista completa; vacía = ninguno). */
  contratarServicios: (reservaId: number, token: string | null, servicios: ServicioContratado[]) =>
    api.put<{ servicios: unknown[]; total: Total }>(
      `/reservas/${reservaId}/servicios`,
      { servicios },
      conToken(token),
    ),

  /** 9. Aplicar código promocional. */
  aplicarPromocion: (reservaId: number, token: string | null, codigo: string) =>
    api.put<PromocionAplicada>(`/reservas/${reservaId}/promocion`, { codigo }, conToken(token)),

  /** 10. Quitar el código promocional. */
  quitarPromocion: (reservaId: number, token: string | null) =>
    api.delete<{ total: Total }>(`/reservas/${reservaId}/promocion`, conToken(token)),

  /** 11. Revalida el precio e inicia el pago. 409 PRECIO_CAMBIADO si el total ya no es el mismo. */
  iniciarPago: (reservaId: number, token: string | null, totalEsperado: number) =>
    api.post<PagoIniciado>(`/reservas/${reservaId}/pago`, { totalEsperado }, conToken(token)),

  /** 16. Vincula una compra de invitado a la cuenta con sesión iniciada (JWT + token). */
  asociarCuenta: (reservaId: number, token: string | null) =>
    api.put<Reserva>(`/reservas/${reservaId}/cuenta`, undefined, conToken(token)),

  /** Boleta en PDF (módulo Pagos): primero se busca el id de la boleta de la reserva. */
  descargarComprobante: async (reservaId: number, token: string | null): Promise<Blob> => {
    const boleta = await api.get<{ boletaId: number }>(
      `/pagos/reservas/${reservaId}/boleta`,
      conToken(token),
    )
    return descargarArchivo(`/pagos/boletas/${boleta.boletaId}/pdf`, conToken(token))
  },
}
