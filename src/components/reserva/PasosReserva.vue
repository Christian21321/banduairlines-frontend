<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { useReservaStore } from '@/stores/reserva'
import { formatearCuentaRegresiva } from '@/utils/formato'

/** `actual`: 1 a 4; 0 = todavía no se parte (pantalla "Revisa tu vuelo"). */
const props = defineProps<{ actual: number }>()

const reserva = useReservaStore()
const router = useRouter()

const pasos = [
  { numero: 1, texto: 'Pasajeros', ruta: 'reserva-pasajeros' },
  { numero: 2, texto: 'Asientos', ruta: 'reserva-asientos' },
  { numero: 3, texto: 'Equipaje', ruta: 'reserva-equipaje' },
  { numero: 4, texto: 'Resumen', ruta: 'reserva-resumen' },
]

const ahora = ref(Date.now())
let temporizador: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  temporizador = setInterval(() => (ahora.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(temporizador))

const segundosRestantes = computed(() =>
  reserva.expiraEn === null ? 0 : Math.max(0, (reserva.expiraEn - ahora.value) / 1000),
)
const expirado = computed(() => reserva.expiraEn !== null && segundosRestantes.value <= 0)

function estadoDe(numero: number): 'completado' | 'actual' | 'pendiente' {
  if (numero < props.actual) return 'completado'
  return numero === props.actual ? 'actual' : 'pendiente'
}

function buscarOtroVuelo() {
  reserva.reiniciar()
  void router.push({ name: 'inicio' })
}
</script>

<template>
  <div class="barra-pasos">
    <ol class="pasos">
      <li v-for="paso in pasos" :key="paso.numero" class="paso" :class="estadoDe(paso.numero)">
        <component
          :is="estadoDe(paso.numero) === 'completado' ? RouterLink : 'span'"
          v-bind="estadoDe(paso.numero) === 'completado' ? { to: { name: paso.ruta } } : {}"
          class="paso-contenido"
          :aria-current="estadoDe(paso.numero) === 'actual' ? 'step' : undefined"
        >
          <span class="circulo" aria-hidden="true">{{
            estadoDe(paso.numero) === 'completado' ? '✓' : paso.numero
          }}</span>
          <span class="texto">{{ paso.texto }}</span>
        </component>
      </li>
    </ol>

    <p v-if="reserva.expiraEn !== null" class="contador" role="timer">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.4" />
        <path d="M8 4.5V8l2.2 1.6" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
      Tu selección se mantiene por
      <strong>{{ formatearCuentaRegresiva(segundosRestantes) }}</strong>
    </p>
  </div>

  <div v-if="expirado" class="superposicion" role="alertdialog" aria-modal="true" aria-labelledby="titulo-expirado">
    <div class="dialogo">
      <h2 id="titulo-expirado">Tu selección expiró</h2>
      <p>Liberamos los asientos que tenías retenidos. Puedes buscar el vuelo otra vez.</p>
      <button type="button" class="boton-azul" @click="buscarOtroVuelo">Buscar vuelos</button>
    </div>
  </div>
</template>

<style scoped>
.barra-pasos {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  background: #fff;
  border-radius: 14px;
  padding: 0.7rem 1.25rem;
}

.pasos {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  list-style: none;
  margin: 0;
  padding: 0;
}

.paso {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  font-size: 0.82rem;
  color: #3a3a3c;
}

.paso:not(:last-child)::after {
  content: '';
  width: 36px;
  height: 1.5px;
  background: #3a3a3c;
}

.paso.completado:not(:last-child)::after,
.paso.actual:not(:last-child)::after {
  background: var(--bandu-azul);
}

.paso-contenido {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  color: inherit;
  text-decoration: none;
}

.circulo {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid #6b6b70;
  font-size: 0.72rem;
}

.completado .circulo {
  background: var(--bandu-verde-suave);
  border-color: var(--bandu-verde-suave);
  color: var(--bandu-verde-texto);
}

.actual .circulo {
  background: var(--bandu-azul);
  border-color: var(--bandu-azul);
  color: #fff;
}

.actual .texto {
  color: var(--bandu-azul);
  font-weight: 600;
}

.contador {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0.3rem 0.8rem;
  border: 1.5px solid var(--bandu-azul);
  border-radius: 999px;
  color: var(--bandu-azul);
  font-size: 0.75rem;
}

.superposicion {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 0.45);
  z-index: 50;
  padding: 1rem;
}

.dialogo {
  background: #fff;
  border-radius: 18px;
  padding: 1.75rem;
  max-width: 400px;
  text-align: center;
  display: grid;
  gap: 0.75rem;
}

.dialogo h2,
.dialogo p {
  margin: 0;
}

@media (max-width: 640px) {
  .pasos,
  .paso {
    gap: 0.6rem;
  }
  .paso:not(:last-child)::after {
    width: 12px;
  }
  .texto {
    display: none;
  }
  .actual .texto {
    display: inline;
  }
}
</style>
