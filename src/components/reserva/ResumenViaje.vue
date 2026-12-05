<script setup lang="ts">
import { computed } from 'vue'

import { useReservaStore } from '@/stores/reserva'
import {
  formatearClp,
  formatearFechaCorta,
  formatearHora,
  formatearPeso,
  textoPasajeros,
} from '@/utils/formato'

const reserva = useReservaStore()

const datos = computed(() => reserva.reserva)
const primero = computed(() => datos.value?.itinerario[0])
const ultimo = computed(() => datos.value?.itinerario[datos.value.itinerario.length - 1])

const lineas = computed(() => reserva.total?.lineas ?? [])
const tiene = (concepto: string) => lineas.value.some((l) => l.concepto === concepto)

const codigosAsientos = computed(() =>
  reserva.pasajeros.flatMap((p) => Object.values(p.asientos)).join(', '),
)
</script>

<template>
  <aside v-if="datos && primero && ultimo && reserva.total" class="resumen" aria-label="Resumen de tu viaje">
    <p class="sobretitulo">TU VIAJE</p>
    <h2>{{ primero.origen }} → {{ ultimo.destino }}</h2>
    <p class="detalle">
      {{ formatearFechaCorta(primero.salidaProgramada) }} · {{ primero.codigoVuelo }} ·
      {{ formatearHora(primero.salidaProgramada) }} – {{ formatearHora(ultimo.llegadaProgramada) }}
    </p>
    <p class="detalle">{{ textoPasajeros(datos.cantidadPasajeros) }} · Tarifa {{ datos.pack }}</p>

    <dl class="lineas">
      <div v-for="linea in lineas" :key="linea.concepto" :class="{ descuento: linea.concepto === 'DESCUENTO' }">
        <dt>
          {{ linea.descripcion }}<template v-if="linea.concepto === 'ASIENTOS' && codigosAsientos">
            ({{ codigosAsientos }})</template
          >
        </dt>
        <dd>{{ formatearPeso(linea.montoCLP) }}</dd>
      </div>
      <div v-if="!tiene('ASIENTOS')" class="pendiente">
        <dt>Asientos</dt>
        <dd>Por elegir</dd>
      </div>
      <div v-if="!tiene('EQUIPAJE') && !tiene('SERVICIOS')" class="pendiente">
        <dt>Equipaje</dt>
        <dd>Por elegir</dd>
      </div>
    </dl>

    <p class="total">
      <span>Total</span>
      <strong>{{ formatearClp(reserva.total.totalCLP) }}</strong>
    </p>
  </aside>
</template>

<style scoped>
.resumen {
  background: #fff;
  border-radius: var(--bandu-radio-panel);
  padding: 1.25rem;
  position: sticky;
  top: 1rem;
}

.sobretitulo {
  margin: 0;
  font-size: 0.65rem;
  letter-spacing: 0.06em;
  color: var(--color-texto-suave);
}

h2 {
  margin: 0.2rem 0 0.4rem;
  font-size: 1.15rem;
}

.detalle {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-texto-suave);
}

.lineas {
  margin: 1rem 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-borde);
  display: grid;
  gap: 0.45rem;
  font-size: 0.78rem;
}

.lineas div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

dt,
dd {
  margin: 0;
}

.pendiente {
  color: var(--color-texto-suave);
}

.descuento dd {
  color: var(--color-exito);
}

.total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 0.9rem 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-borde);
  font-size: 0.85rem;
  font-weight: 600;
}

.total strong {
  color: var(--bandu-azul);
  font-size: 1.3rem;
}
</style>
