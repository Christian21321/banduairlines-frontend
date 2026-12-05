<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router'

import { useSesionStore } from '@/stores/sesion'

const sesion = useSesionStore()
const router = useRouter()

// TODO: las rutas de los demás módulos se irán creando; mientras tanto caen en "no encontrado".
const enlaces = [
  { texto: 'Comprar Vuelos', ruta: '/' },
  { texto: 'Check-in Online', ruta: '/checkin' },
  { texto: 'Estado de Vuelo', ruta: '/estado-vuelo' },
  { texto: 'Gestionar Mi Reserva', ruta: '/gestionar-reserva' },
  { texto: 'Servicios Adicionales', ruta: '/servicios-adicionales' },
]

async function salir() {
  // cerrarSesion limpia la sesión local en su finally; si el backend falla, igual se sale.
  await sesion.cerrarSesion().catch(() => {})
  await router.push({ name: 'inicio' })
}
</script>

<template>
  <header class="encabezado">
    <nav class="navegacion" aria-label="Principal">
      <RouterLink :to="{ name: 'inicio' }" class="marca" aria-label="BanduAirlines, inicio">
        <img src="@/assets/logo-banduairlines.svg" alt="BanduAirlines" />
      </RouterLink>

      <ul class="enlaces">
        <li v-for="enlace in enlaces" :key="enlace.ruta">
          <RouterLink :to="enlace.ruta" class="enlace">{{ enlace.texto }}</RouterLink>
        </li>
      </ul>

      <div class="acciones">
        <template v-if="sesion.usuario">
          <RouterLink v-if="sesion.esAdministrador" :to="{ name: 'admin' }" class="enlace"
            >Administración</RouterLink
          >
          <RouterLink :to="{ name: 'cuenta' }" class="enlace">{{
            sesion.usuario.nombres
          }}</RouterLink>
          <button type="button" class="boton-borde" @click="salir">Cerrar sesión</button>
        </template>
        <RouterLink v-else :to="{ name: 'inicio-sesion' }" class="boton-borde">
          Iniciar Sesión / Registrarse
        </RouterLink>
        <RouterLink to="/mis-viajes" class="boton-azul">Mis Viajes</RouterLink>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.encabezado {
  background: var(--color-superficie);
  border-bottom: 1px solid var(--color-borde);
}

.navegacion {
  max-width: 1280px;
  margin: 0 auto;
  padding: 0.6rem 1rem;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.marca img {
  height: 30px;
  display: block;
}

.enlaces {
  display: flex;
  gap: 1.5rem;
  list-style: none;
  margin: 0 auto;
  padding: 0;
}

.enlace {
  font-size: 0.82rem;
  font-weight: 500;
  color: #1d1d1f;
  text-decoration: none;
}

.enlace:hover,
.enlace.router-link-exact-active {
  color: var(--bandu-azul);
}

.acciones {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
</style>
