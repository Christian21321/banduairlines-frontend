<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { formatearClp, formatearPeso } from '@/utils/formato'

defineProps<{
  cambio: { tarifaAnterior: number; tarifaNueva: number; totalAnterior: number; totalNuevo: number }
  procesando?: boolean
}>()

const emit = defineEmits<{ aceptar: []; rechazar: [] }>()

const dialogo = ref<HTMLElement | null>(null)

function alPresionarTecla(evento: KeyboardEvent) {
  if (evento.key === 'Escape') emit('rechazar')
}

onMounted(() => {
  dialogo.value?.focus()
  document.addEventListener('keydown', alPresionarTecla)
})
onBeforeUnmount(() => document.removeEventListener('keydown', alPresionarTecla))
</script>

<template>
  <div class="superposicion">
    <div
      ref="dialogo"
      class="dialogo"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="titulo-cambio-precio"
      aria-describedby="texto-cambio-precio"
      tabindex="-1"
    >
      <span class="icono" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path d="M12 3 2.5 20h19L12 3Z" fill="none" stroke="#b3261e" stroke-width="1.6" />
          <path d="M12 10v4.5M12 17.2v.1" stroke="#b3261e" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      </span>
      <h2 id="titulo-cambio-precio">El precio de tu vuelo cambió</h2>
      <p id="texto-cambio-precio" class="texto">
        El precio se actualizó mientras completabas tu compra. Para seguir necesitamos que aceptes
        el nuevo total.
      </p>

      <dl class="comparacion">
        <div>
          <dt>Tarifa</dt>
          <dd>
            <s>{{ formatearPeso(cambio.tarifaAnterior) }}</s> → <strong>{{ formatearPeso(cambio.tarifaNueva) }}</strong>
          </dd>
        </div>
        <div class="anterior">
          <dt>Total anterior</dt>
          <dd>
            <s>{{ formatearPeso(cambio.totalAnterior) }}</s>
          </dd>
        </div>
        <div class="nuevo">
          <dt>Nuevo total</dt>
          <dd>
            <strong>{{ formatearClp(cambio.totalNuevo) }}</strong>
            <span class="diferencia">+{{ formatearPeso(cambio.totalNuevo - cambio.totalAnterior) }}</span>
          </dd>
        </div>
      </dl>

      <p class="nota">Tus asientos y equipaje se mantienen igual.</p>

      <div class="botones">
        <button type="button" class="boton-borde" :disabled="procesando" @click="emit('rechazar')">
          No acepto, volver
        </button>
        <button type="button" class="boton-azul" :disabled="procesando" @click="emit('aceptar')">
          Aceptar y continuar al pago
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.superposicion {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 0.5);
  z-index: 60;
  padding: 1rem;
}

.dialogo {
  background: #fff;
  border-radius: 20px;
  padding: 1.5rem;
  width: min(440px, 100%);
}

.dialogo:focus {
  outline: none;
}

.icono {
  display: inline-grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--bandu-rojo-suave);
}

h2 {
  margin: 0.75rem 0 0.4rem;
  font-size: 1.2rem;
}

.texto {
  margin: 0 0 1rem;
  font-size: 0.8rem;
  color: var(--color-texto-suave);
}

.comparacion {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 12px;
  background: #f2f2f3;
  display: grid;
  gap: 0.5rem;
  font-size: 0.78rem;
}

.comparacion div {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

dt,
dd {
  margin: 0;
}

.anterior {
  color: var(--color-texto-suave);
}

.nuevo {
  padding-top: 0.5rem;
  border-top: 1px solid var(--color-borde);
  font-weight: 600;
}

.nuevo strong {
  color: var(--bandu-azul);
  font-size: 1.15rem;
}

.diferencia {
  display: inline-block;
  margin-left: 0.4rem;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: var(--bandu-rojo-suave);
  color: #6b1212;
  font-size: 0.7rem;
}

.nota {
  margin: 0.75rem 0 1rem;
  font-size: 0.75rem;
  color: var(--color-texto-suave);
}

.botones {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}
</style>
