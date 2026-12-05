<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { ErrorApi } from '@/api/http'
import PasosReserva from '@/components/reserva/PasosReserva.vue'
import { useReservaStore } from '@/stores/reserva'
import { useSesionStore } from '@/stores/sesion'
import {
  formatearDuracion,
  formatearFechaLarga,
  formatearHora,
  minutosEntre,
  textoPasajeros,
} from '@/utils/formato'
import { seleccionDesdeQuery } from '@/utils/seleccion'
import { etiquetaIncluido } from '@/utils/servicios'

const reserva = useReservaStore()
const sesion = useSesionStore()
const route = useRoute()
const router = useRouter()

const cargando = ref(true)
const error = ref('')

async function preparar() {
  cargando.value = true
  error.value = ''
  try {
    const elegido = seleccionDesdeQuery(route.query)
    if (elegido) {
      // Una selección nueva reemplaza a la anterior: se libera lo que estaba retenido.
      if (reserva.reservaId !== null) await reserva.abandonar()
      await reserva.iniciar(elegido)
      // Se quita la query para que recargar la página no cree otra reserva.
      await router.replace({ name: 'reserva-vuelo' })
    } else if (!reserva.hayReserva) {
      await router.replace({ name: 'inicio' })
      return
    }
    // Una compra retenida por tiempo: si se recarga, se trae el estado real del servidor.
    if (!elegido) await reserva.refrescar()
  } catch (causa) {
    if (!(causa instanceof ErrorApi)) throw causa
    error.value = causa.message
  } finally {
    cargando.value = false
  }
}

onMounted(preparar)

const datos = computed(() => reserva.reserva)
const primero = computed(() => datos.value?.itinerario[0])
const ultimo = computed(() => datos.value?.itinerario[datos.value.itinerario.length - 1])

function ciudad(codigo: string): string {
  return reserva.seleccion?.ciudades?.[codigo] ?? ''
}

const escalas = computed(() => {
  const n = (datos.value?.itinerario.length ?? 1) - 1
  if (n <= 0) return 'Directo'
  return n === 1 ? '1 escala' : `${n} escalas`
})

const codigosVuelo = computed(() => datos.value?.itinerario.map((t) => t.codigoVuelo).join(' + ') ?? '')

function continuar() {
  void router.push({ name: 'reserva-pasajeros' })
}

function iniciarSesion() {
  void router.push({ name: 'inicio-sesion', query: { redirigir: '/reserva/pasajeros' } })
}
</script>

<template>
  <div class="fondo-flujo">
    <div class="flujo">
      <PasosReserva :actual="0" />

      <p v-if="cargando" class="estado" role="status">Reservando tu selección…</p>

      <div v-else-if="error" class="aviso aviso-error bloque-error" role="alert">
        <span>{{ error }}</span>
        <RouterLink :to="{ name: 'inicio' }" class="enlace-subrayado">Volver a buscar</RouterLink>
      </div>

      <template v-else-if="datos && primero && ultimo">
        <h1 class="flujo-titulo">Revisa tu vuelo antes de continuar</h1>

        <section class="panel vuelo" aria-label="Detalle del vuelo">
          <div class="trayecto">
            <div class="extremo">
              <strong class="hora">{{ formatearHora(primero.salidaProgramada) }}</strong>
              <span class="lugar">
                {{ primero.origen }}<template v-if="ciudad(primero.origen)"> · {{ ciudad(primero.origen) }}</template>
              </span>
            </div>
            <div class="linea">
              <span>
                {{ formatearDuracion(minutosEntre(primero.salidaProgramada, ultimo.llegadaProgramada)) }} ·
                {{ escalas }}
              </span>
            </div>
            <div class="extremo derecha">
              <strong class="hora">{{ formatearHora(ultimo.llegadaProgramada) }}</strong>
              <span class="lugar">
                {{ ultimo.destino }}<template v-if="ciudad(ultimo.destino)"> · {{ ciudad(ultimo.destino) }}</template>
              </span>
            </div>
          </div>

          <div class="datos">
            <span>{{ formatearFechaLarga(primero.salidaProgramada) }}</span>
            <span>Vuelo {{ codigosVuelo }}</span>
            <span>{{ textoPasajeros(datos.cantidadPasajeros) }}</span>
            <strong class="tarifa">Tarifa {{ datos.pack }}</strong>
            <RouterLink :to="{ name: 'inicio' }" class="cambiar enlace-subrayado">Cambiar vuelo</RouterLink>
          </div>

          <ul v-if="reserva.catalogo" class="incluye">
            <li
              v-for="incluido in reserva.catalogo.incluidos"
              :key="incluido.tipo"
              class="etiqueta etiqueta-verde"
            >
              {{ etiquetaIncluido(incluido) }} incluido
            </li>
          </ul>
        </section>

        <h2 class="como">¿Cómo quieres continuar?</h2>

        <div class="opciones">
          <section v-if="sesion.usuario" class="opcion destacada">
            <h3>Continuar como {{ sesion.usuario.nombres }}</h3>
            <p>Tus datos se completan solos y la reserva queda guardada en Mis Viajes.</p>
            <button type="button" class="boton-blanco" @click="continuar">Continuar</button>
          </section>
          <template v-else>
            <section class="opcion">
              <h3>Iniciar sesión</h3>
              <p>Tus datos se completan solos y la reserva queda guardada en Mis Viajes.</p>
              <button type="button" class="boton-borde" @click="iniciarSesion">Iniciar sesión</button>
            </section>
            <section class="opcion destacada">
              <h3>Continuar como invitado</h3>
              <p>No necesitas una cuenta. Te enviamos el código de reserva por correo.</p>
              <button type="button" class="boton-blanco" @click="continuar">Continuar como invitado</button>
            </section>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.estado {
  margin-top: 2rem;
  color: var(--color-texto-suave);
}

.bloque-error {
  margin-top: 2rem;
  justify-content: space-between;
}

.vuelo {
  padding: 1.5rem 2rem;
}

.trayecto {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 1.5rem;
}

.extremo {
  display: grid;
}

.extremo.derecha {
  text-align: right;
}

.hora {
  font-size: 1.9rem;
  line-height: 1.1;
}

.lugar {
  font-size: 0.78rem;
  color: var(--color-texto-suave);
}

.linea {
  text-align: center;
  font-size: 0.72rem;
  color: var(--color-texto-suave);
  border-bottom: 1.5px solid #1d1d1f;
  padding-bottom: 0.25rem;
  align-self: center;
}

.datos {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.5rem;
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-borde);
  font-size: 0.82rem;
}

.tarifa {
  color: var(--bandu-azul);
}

.cambiar {
  margin-left: auto;
}

.incluye {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  list-style: none;
  padding: 0;
  margin: 0.9rem 0 0;
}

.como {
  margin: 1.75rem 0 0.75rem;
  font-size: 1rem;
}

.opciones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1.25rem;
}

.opcion {
  background: #fff;
  border-radius: var(--bandu-radio-panel);
  padding: 1.5rem;
  display: grid;
  gap: 0.5rem;
  align-content: start;
  justify-items: start;
}

.opcion h3,
.opcion p {
  margin: 0;
}

.opcion p {
  font-size: 0.82rem;
  color: var(--color-texto-suave);
  margin-bottom: 0.6rem;
}

.opcion.destacada {
  background: var(--bandu-azul);
  color: #fff;
}

.opcion.destacada p {
  color: #dbe6fb;
}

.boton-blanco {
  padding: 0.6rem 1.4rem;
  border: none;
  border-radius: 999px;
  background: #fff;
  color: var(--bandu-azul);
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
}

.boton-blanco:hover {
  background: var(--bandu-azul-suave);
}

.boton-blanco:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .trayecto {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
  .extremo.derecha {
    text-align: left;
  }
}
</style>
