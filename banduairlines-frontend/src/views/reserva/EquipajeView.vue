<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ErrorApi } from '@/api/http'
import { reservaApi } from '@/api/reserva'
import PasosReserva from '@/components/reserva/PasosReserva.vue'
import ResumenViaje from '@/components/reserva/ResumenViaje.vue'
import { useReservaStore } from '@/stores/reserva'
import { formatearPeso } from '@/utils/formato'
import { etiquetaIncluido } from '@/utils/servicios'

const reserva = useReservaStore()
const router = useRouter()

const cargando = ref(true)
const errorCarga = ref('')
const errorAccion = ref('')
const guardando = ref(false)

async function cargar() {
  cargando.value = true
  errorCarga.value = ''
  try {
    if (!reserva.catalogo && reserva.reservaId !== null) {
      reserva.catalogo = await reservaApi.obtenerServicios(reserva.reservaId, reserva.compraToken)
    }
  } catch (causa) {
    errorCarga.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos cargar los servicios adicionales.'
  } finally {
    cargando.value = false
  }
}

onMounted(cargar)

const pasajeros = computed(() =>
  reserva.pasajeros.flatMap((p, indice) => (p.tipo === 'BEBE' ? [] : [{ p, indice }])),
)

const disponibles = computed(() => reserva.catalogo?.disponibles ?? [])
const incluidos = computed(() => reserva.catalogo?.incluidos ?? [])

function asientosDe(indice: number): string {
  const p = reserva.pasajeros[indice]
  return p ? Object.values(p.asientos).join(' · ') : ''
}

async function continuar() {
  guardando.value = true
  errorAccion.value = ''
  try {
    await reserva.guardarServicios()
    await router.push({ name: 'reserva-resumen' })
  } catch (causa) {
    if (!(causa instanceof ErrorApi)) throw causa
    errorAccion.value = causa.message
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <div class="fondo-flujo">
    <div v-if="reserva.reserva" class="flujo">
      <PasosReserva :actual="3" />

      <div class="flujo-columnas">
        <section>
          <h1 class="flujo-titulo">Equipaje y servicios</h1>
          <p class="flujo-subtitulo">
            Agrega lo que necesites por pasajero. Lo incluido en tu tarifa ya está considerado.
          </p>

          <p v-if="cargando" role="status" class="estado">Cargando servicios…</p>
          <div v-else-if="errorCarga" class="aviso aviso-error" role="alert">
            <span>{{ errorCarga }}</span>
            <button type="button" class="enlace-subrayado" @click="cargar">Reintentar</button>
          </div>

          <template v-else>
            <section
              v-for="{ p, indice } in pasajeros"
              :key="p.ref"
              class="panel"
              :aria-labelledby="`titulo-equipaje-${indice}`"
            >
              <header class="cabecera">
                <h2 :id="`titulo-equipaje-${indice}`">
                  {{ reserva.nombreCorto(indice) }}
                  <template v-if="asientosDe(indice)"> · {{ asientosDe(indice) }}</template>
                </h2>
                <ul class="incluido">
                  <li v-for="incluido in incluidos" :key="incluido.tipo" class="etiqueta etiqueta-verde">
                    {{ etiquetaIncluido(incluido) }}
                  </li>
                </ul>
              </header>

              <p v-if="disponibles.length === 0" class="vacio">
                Tu tarifa no tiene servicios adicionales disponibles.
              </p>
              <ul v-else class="servicios">
                <li v-for="servicio in disponibles" :key="servicio.servicioId" class="servicio">
                  <span class="icono" aria-hidden="true">
                    <svg v-if="servicio.categoria === 'EQUIPAJE'" viewBox="0 0 24 24" width="22" height="22">
                      <rect x="6" y="7" width="12" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" />
                      <path d="M10 7V5h4v2M9 11v5M15 11v5" fill="none" stroke="currentColor" stroke-width="1.5" />
                    </svg>
                    <svg v-else viewBox="0 0 24 24" width="22" height="22">
                      <path d="M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V8Z" fill="none" stroke="currentColor" stroke-width="1.5" />
                    </svg>
                  </span>
                  <span class="descripcion">
                    <strong>{{ servicio.nombre }}</strong>
                    <small>
                      {{ formatearPeso(servicio.precioCLP) }}
                      {{ servicio.porTramo ? 'por tramo' : '' }}
                    </small>
                  </span>
                  <span class="contador">
                    <button
                      type="button"
                      class="paso"
                      :aria-label="`Quitar ${servicio.nombre} de ${reserva.nombreCorto(indice)}`"
                      :disabled="(p.servicios[servicio.servicioId] ?? 0) === 0"
                      @click="reserva.cambiarCantidad(indice, servicio, -1)"
                    >
                      −
                    </button>
                    <output aria-live="polite">{{ p.servicios[servicio.servicioId] ?? 0 }}</output>
                    <button
                      type="button"
                      class="paso"
                      :aria-label="`Agregar ${servicio.nombre} a ${reserva.nombreCorto(indice)}`"
                      :disabled="(p.servicios[servicio.servicioId] ?? 0) >= servicio.maximoPorPasajero"
                      @click="reserva.cambiarCantidad(indice, servicio, 1)"
                    >
                      +
                    </button>
                  </span>
                </li>
              </ul>
            </section>
          </template>

          <p v-if="errorAccion" class="aviso aviso-error" role="alert">{{ errorAccion }}</p>

          <div class="acciones-flujo">
            <RouterLink :to="{ name: 'reserva-asientos' }" class="boton-borde">Volver</RouterLink>
            <button type="button" class="boton-azul" :disabled="guardando || cargando" @click="continuar">
              {{ guardando || reserva.guardandoServicios ? 'Guardando…' : 'Revisar resumen' }}
            </button>
          </div>
        </section>

        <ResumenViaje />
      </div>
    </div>
  </div>
</template>

<style scoped>
.estado,
.vacio {
  color: var(--color-texto-suave);
}

.cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--color-borde);
  margin-bottom: 0.25rem;
}

.cabecera h2 {
  margin: 0;
}

.incluido {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
  list-style: none;
  margin: 0;
  padding: 0;
}

.servicios {
  list-style: none;
  margin: 0;
  padding: 0;
}

.servicio {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.85rem 0;
}

.servicio + .servicio {
  border-top: 1px solid var(--color-borde);
}

.icono {
  color: #6b6b70;
  display: grid;
}

.descripcion {
  flex: 1;
  display: grid;
  line-height: 1.3;
}

.descripcion strong {
  font-size: 0.85rem;
}

.descripcion small {
  color: var(--color-texto-suave);
  font-size: 0.75rem;
}

.contador {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-weight: 600;
}

.contador output {
  min-width: 1.2rem;
  text-align: center;
}

.paso {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1.5px solid #1d1d1f;
  background: #fff;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}

.paso:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.paso:focus-visible {
  outline: 3px solid #7aa4ee;
  outline-offset: 2px;
}

.aviso {
  margin: 0 0 1rem;
}
</style>
