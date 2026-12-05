import { createRouter, createWebHistory } from 'vue-router'

import { useReservaStore } from '@/stores/reserva'
import { useSesionStore } from '@/stores/sesion'
import type { RolUsuario } from '@/types/api'
import InicioView from '@/views/busqueda/InicioView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** Exige sesión iniciada. */
    requiereSesion?: boolean
    /** Roles permitidos; implica `requiereSesion`. */
    roles?: RolUsuario[]
    /** Solo sin sesión (login, recuperación). */
    soloInvitados?: boolean
    /** La vista maneja su propio ancho y fondo (sin el `.contenedor` de App.vue). */
    anchoCompleto?: boolean
    /** Paso del flujo de reserva (1 Pasajeros … 4 Resumen); exige haber completado el anterior. */
    pasoReserva?: number
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'inicio',
      component: InicioView,
    },
    {
      path: '/inicio-sesion',
      name: 'inicio-sesion',
      component: () => import('@/views/cuenta/InicioSesionView.vue'),
      meta: { soloInvitados: true },
    },
    {
      // Ruta fija: el backend envía por correo <RECUPERACION_URL_BASE>?codigoRecuperacion=...
      path: '/restablecer-contrasena',
      name: 'restablecer-contrasena',
      component: () => import('@/views/cuenta/RestablecerContrasenaView.vue'),
      meta: { soloInvitados: true },
    },
    {
      path: '/cuenta',
      name: 'cuenta',
      component: () => import('@/views/cuenta/MiCuentaView.vue'),
      meta: { requiereSesion: true },
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/admin/PanelAdminView.vue'),
      meta: { requiereSesion: true, roles: ['ADMINISTRADOR'] },
    },
    {
      path: '/reserva/vuelo',
      name: 'reserva-vuelo',
      component: () => import('@/views/reserva/RevisarVueloView.vue'),
      meta: { anchoCompleto: true },
    },
    {
      path: '/reserva/pasajeros',
      name: 'reserva-pasajeros',
      component: () => import('@/views/reserva/PasajerosView.vue'),
      meta: { anchoCompleto: true, pasoReserva: 1 },
    },
    {
      path: '/reserva/asientos',
      name: 'reserva-asientos',
      component: () => import('@/views/reserva/AsientosView.vue'),
      meta: { anchoCompleto: true, pasoReserva: 2 },
    },
    {
      path: '/reserva/equipaje',
      name: 'reserva-equipaje',
      component: () => import('@/views/reserva/EquipajeView.vue'),
      meta: { anchoCompleto: true, pasoReserva: 3 },
    },
    {
      path: '/reserva/resumen',
      name: 'reserva-resumen',
      component: () => import('@/views/reserva/ResumenView.vue'),
      meta: { anchoCompleto: true, pasoReserva: 4 },
    },
    {
      path: '/reserva/confirmacion/:idReserva',
      name: 'reserva-confirmacion',
      component: () => import('@/views/reserva/ConfirmacionView.vue'),
      meta: { anchoCompleto: true },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'no-encontrado',
      component: () => import('@/views/comun/NoEncontradoView.vue'),
    },
  ],
})

router.beforeEach((destino) => {
  const sesion = useSesionStore()

  // Flujo de reserva: cada paso exige haber completado el anterior.
  const paso = destino.meta.pasoReserva
  if (paso !== undefined) {
    const reserva = useReservaStore()
    if (!reserva.hayReserva) return { name: 'reserva-vuelo' }
    if (!reserva.puedeAcceder(paso)) return { name: 'reserva-pasajeros' }
  }

  const requiereSesion = destino.meta.requiereSesion || destino.meta.roles !== undefined

  if (requiereSesion && !sesion.usuario) {
    return { name: 'inicio-sesion', query: { redirigir: destino.fullPath } }
  }
  if (destino.meta.roles && sesion.usuario && !destino.meta.roles.includes(sesion.usuario.rol)) {
    return { name: 'inicio' }
  }
  if (destino.meta.soloInvitados && sesion.autenticado) {
    return { name: 'inicio' }
  }
})

export default router
