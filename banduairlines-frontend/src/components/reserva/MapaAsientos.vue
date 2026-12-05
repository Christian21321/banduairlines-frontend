<script setup lang="ts">
import { computed } from 'vue'

import type { AsientoMapa, MapaAsientos, PasajeroForm } from '@/types/reserva'
import { formatearPeso, iniciales } from '@/utils/formato'

const props = defineProps<{
  mapa: MapaAsientos
  pasajeros: PasajeroForm[]
  tramoId: number
  /** Índice del pasajero que está eligiendo. */
  activo: number
  /** Si no es null, solo esos códigos se pueden elegir (niños junto a su adulto). */
  permitidos: Set<string> | null
  bloqueado: boolean
}>()

const emit = defineEmits<{ elegir: [asiento: AsientoMapa]; quitar: [asiento: AsientoMapa] }>()

type Estado = 'ocupado' | 'propio' | 'ajeno' | 'permitido' | 'no-permitido' | 'libre'

type Celda =
  | { tipo: 'asiento'; clave: string; asiento: AsientoMapa | null }
  | { tipo: 'pasillo'; clave: string; numero: number | null }

/** codigo → índice del pasajero que lo tiene en este tramo. */
const ocupadoPor = computed(() => {
  const mapa = new Map<string, number>()
  props.pasajeros.forEach((p, i) => {
    const codigo = p.asientos[props.tramoId]
    if (codigo) mapa.set(codigo, i)
  })
  return mapa
})

const plantilla = computed(() =>
  props.mapa.columnas
    .flatMap((columna) =>
      props.mapa.pasillosDespuesDe.includes(columna) ? ['30px', '28px'] : ['30px'],
    )
    .join(' '),
)

const filas = computed(() =>
  props.mapa.filas.map((fila) => {
    const celdas: Celda[] = []
    let numeroPuesto = false
    for (const columna of props.mapa.columnas) {
      celdas.push({
        tipo: 'asiento',
        clave: `${fila.numero}${columna}`,
        asiento: fila.asientos.find((a) => a.columna === columna) ?? null,
      })
      if (props.mapa.pasillosDespuesDe.includes(columna)) {
        celdas.push({
          tipo: 'pasillo',
          clave: `pasillo-${fila.numero}-${columna}`,
          numero: numeroPuesto ? null : fila.numero,
        })
        numeroPuesto = true
      }
    }
    return { numero: fila.numero, celdas }
  }),
)

function estadoDe(asiento: AsientoMapa): Estado {
  if (asiento.estado === 'NO_DISPONIBLE') return 'ocupado'
  const dueno = ocupadoPor.value.get(asiento.codigo)
  if (dueno !== undefined) return dueno === props.activo ? 'propio' : 'ajeno'
  if (asiento.estado === 'SELECCIONADO') return 'ajeno'
  if (props.permitidos) return props.permitidos.has(asiento.codigo) ? 'permitido' : 'no-permitido'
  return 'libre'
}

function textoDe(asiento: AsientoMapa): string {
  const dueno = ocupadoPor.value.get(asiento.codigo)
  if (dueno === undefined) return asiento.columna
  const p = props.pasajeros[dueno]
  return p ? iniciales(p.nombres, p.apellidos) : asiento.columna
}

function etiquetaDe(asiento: AsientoMapa): string {
  const estado = estadoDe(asiento)
  const base = `Asiento ${asiento.codigo}`
  if (estado === 'ocupado') return `${base}, no disponible`
  if (estado === 'propio' || estado === 'ajeno') {
    const dueno = ocupadoPor.value.get(asiento.codigo)
    const p = dueno === undefined ? undefined : props.pasajeros[dueno]
    return `${base}, asignado a ${p ? `${p.nombres} ${p.apellidos}`.trim() || 'un pasajero' : 'otro pasajero'}`
  }
  if (estado === 'no-permitido') return `${base}, no permitido para este pasajero`
  const precio = asiento.incluidoEnPack ? 'incluido en tu tarifa' : formatearPeso(asiento.precioCLP)
  return `${base}${asiento.categoria === 'PREFERENTE' ? ', preferente' : ''}, ${precio}`
}

function deshabilitado(asiento: AsientoMapa): boolean {
  if (props.bloqueado) return true
  const estado = estadoDe(asiento)
  return estado === 'ocupado' || estado === 'ajeno' || estado === 'no-permitido'
}

function alPulsar(asiento: AsientoMapa) {
  if (deshabilitado(asiento)) return
  if (estadoDe(asiento) === 'propio') emit('quitar', asiento)
  else emit('elegir', asiento)
}
</script>

<template>
  <div class="avion" :class="{ bloqueado }" role="group" aria-label="Mapa de asientos">
    <div class="fila encabezado" :style="{ gridTemplateColumns: plantilla }" aria-hidden="true">
      <template v-for="columna in mapa.columnas" :key="columna">
        <span>{{ columna }}</span>
        <span v-if="mapa.pasillosDespuesDe.includes(columna)" />
      </template>
    </div>

    <div
      v-for="fila in filas"
      :key="fila.numero"
      class="fila"
      :style="{ gridTemplateColumns: plantilla }"
    >
      <template v-for="celda in fila.celdas" :key="celda.clave">
        <span v-if="celda.tipo === 'pasillo'" class="numero" aria-hidden="true">{{ celda.numero }}</span>
        <span v-else-if="!celda.asiento" class="asiento vacio" />
        <button
          v-else
          type="button"
          class="asiento"
          :class="[estadoDe(celda.asiento), { preferente: celda.asiento.categoria === 'PREFERENTE' }]"
          :disabled="deshabilitado(celda.asiento)"
          :aria-label="etiquetaDe(celda.asiento)"
          :aria-pressed="estadoDe(celda.asiento) === 'propio'"
          @click="alPulsar(celda.asiento)"
        >
          {{ textoDe(celda.asiento) }}
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.avion {
  background: #fff;
  border-radius: 110px 110px 24px 24px;
  padding: 2.75rem 1.25rem 1.25rem;
  display: grid;
  gap: 0.45rem;
  justify-content: center;
  width: fit-content;
}

.avion.bloqueado {
  opacity: 0.55;
}

.fila {
  display: grid;
  gap: 0.4rem;
  align-items: center;
  justify-items: center;
}

.encabezado {
  font-size: 0.7rem;
  color: var(--color-texto-suave);
  margin-bottom: 0.25rem;
}

.numero {
  font-size: 0.72rem;
  color: var(--color-texto-suave);
}

.asiento {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  border: 1.5px solid #3a3a3c;
  background: #fff;
  color: #1d1d1f;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}

.asiento.preferente {
  border-color: var(--bandu-azul);
}

.asiento.ocupado {
  background: #d4d4d8;
  border-color: #d4d4d8;
  cursor: not-allowed;
  font-size: 0;
}

.asiento.propio,
.asiento.ajeno {
  background: var(--bandu-azul);
  border-color: var(--bandu-azul);
  color: #fff;
}

.asiento.ajeno {
  cursor: not-allowed;
}

.asiento.permitido {
  background: var(--bandu-verde-suave);
  border-color: #3b9b4a;
}

.asiento.no-permitido {
  border-style: dashed;
  border-color: #a1a1a6;
  color: #a1a1a6;
  cursor: not-allowed;
}

.asiento.vacio {
  border: none;
  background: transparent;
}

.asiento:focus-visible {
  outline: 3px solid #7aa4ee;
  outline-offset: 1px;
}
</style>
