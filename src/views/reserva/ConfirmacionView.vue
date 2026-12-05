<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

import { ErrorApi } from '@/api/http'
import { reservaApi } from '@/api/reserva'
import { leerTokenCompra, useReservaStore } from '@/stores/reserva'
import { useSesionStore } from '@/stores/sesion'
import type { Reserva } from '@/types/reserva'
import { formatearClp, formatearFechaLarga, formatearHora } from '@/utils/formato'

const route = useRoute()
const sesion = useSesionStore()
const almacen = useReservaStore()

const idReserva = computed(() => Number(route.params.idReserva))
/** Invitado: el token que entregó POST /reservas (sobrevive a la ida y vuelta a la pasarela). */
const token = computed(() => (Number.isInteger(idReserva.value) ? leerTokenCompra(idReserva.value) : null))

const datos = ref<Reserva | null>(null)
const cargando = ref(true)
const errorCarga = ref('')
const copiado = ref(false)

const descargando = ref(false)
const errorDescarga = ref('')

const guardandoEnCuenta = ref(false)
const guardadoEnCuenta = ref(false)
const errorCuenta = ref('')

let sondeo: ReturnType<typeof setInterval> | undefined

async function cargar(silencioso = false) {
  if (!silencioso) cargando.value = true
  errorCarga.value = ''
  try {
    if (!Number.isInteger(idReserva.value)) throw new Error('Reserva inválida')
    datos.value = await reservaApi.obtener(idReserva.value, token.value)
    if (datos.value.estado === 'CONFIRMADA' && almacen.reservaId === idReserva.value) {
      // Compra terminada: se limpia el borrador del flujo (el token queda para el comprobante).
      almacen.reiniciar()
    }
  } catch (causa) {
    errorCarga.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos cargar los datos de tu reserva.'
  } finally {
    cargando.value = false
  }
}

onMounted(async () => {
  await cargar()
  // El resultado del pago llega desde PAGOS: mientras esté pendiente, se vuelve a consultar.
  sondeo = setInterval(() => {
    if (datos.value?.estado === 'PENDIENTE_PAGO') void cargar(true)
  }, 5000)
})
onBeforeUnmount(() => clearInterval(sondeo))

const confirmada = computed(() => datos.value?.estado === 'CONFIRMADA')
const cancelada = computed(() => datos.value?.estado === 'CANCELADA')
const primero = computed(() => datos.value?.itinerario[0])
const ultimo = computed(() => datos.value?.itinerario[datos.value.itinerario.length - 1])

function nombreDe(pasajeroId: number): string {
  const p = datos.value?.pasajeros.find((o) => o.pasajeroId === pasajeroId)
  return p ? `${p.nombres} ${p.apellidos}` : ''
}

const filas = computed(() =>
  (datos.value?.pasajeros ?? []).map((p) => {
    const asientos = (datos.value?.asientos ?? [])
      .filter((a) => a.pasajeroId === p.pasajeroId && a.asiento)
      .map((a) => a.asiento)
    const servicios = (datos.value?.servicios ?? [])
      .filter((s) => s.pasajeroId === p.pasajeroId)
      .reduce<Record<string, number>>((acc, s) => {
        acc[s.nombre] = Math.max(acc[s.nombre] ?? 0, s.cantidad)
        return acc
      }, {})
    const extras = Object.entries(servicios).map(([nombre, cantidad]) => `${cantidad} × ${nombre}`)
    return {
      id: p.pasajeroId,
      nombre: nombreDe(p.pasajeroId),
      asiento: p.tipo === 'BEBE' ? 'En brazos' : asientos.length > 0 ? asientos.join(' · ') : 'Por asignar',
      equipaje: extras.length > 0 ? extras.join(' + ') : 'Sin adicionales',
    }
  }),
)

async function copiarCodigo() {
  if (!datos.value) return
  try {
    await navigator.clipboard.writeText(datos.value.codigoReserva)
    copiado.value = true
    setTimeout(() => (copiado.value = false), 2000)
  } catch {
    // Sin permiso de portapapeles: el código sigue visible para copiarlo a mano.
  }
}

async function descargarComprobante() {
  descargando.value = true
  errorDescarga.value = ''
  try {
    const archivo = await reservaApi.descargarComprobante(idReserva.value, token.value)
    const url = URL.createObjectURL(archivo)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `comprobante-${datos.value?.codigoReserva ?? idReserva.value}.pdf`
    enlace.click()
    URL.revokeObjectURL(url)
  } catch (causa) {
    errorDescarga.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos descargar el comprobante.'
  } finally {
    descargando.value = false
  }
}

/** Compra hecha como invitado y luego con sesión iniciada: se vincula a la cuenta (contrato 16). */
async function guardarEnMisViajes() {
  guardandoEnCuenta.value = true
  errorCuenta.value = ''
  try {
    await reservaApi.asociarCuenta(idReserva.value, token.value)
    guardadoEnCuenta.value = true
  } catch (causa) {
    if (!(causa instanceof ErrorApi)) throw causa
    if (causa.code === 'YA_ASOCIADA') guardadoEnCuenta.value = true
    else errorCuenta.value = causa.message
  } finally {
    guardandoEnCuenta.value = false
  }
}
</script>

<template>
  <div class="fondo-flujo">
    <div class="flujo-angosto">
      <p v-if="cargando" role="status" class="estado">Cargando tu reserva…</p>

      <div v-else-if="errorCarga" class="aviso aviso-error" role="alert">
        <span>{{ errorCarga }}</span>
        <button type="button" class="enlace-subrayado" @click="cargar()">Reintentar</button>
      </div>

      <template v-else-if="datos && primero && ultimo">
        <header class="titulo">
          <span class="check" :class="{ pendiente: !confirmada }" aria-hidden="true">
            {{ confirmada ? '✓' : cancelada ? '✕' : '…' }}
          </span>
          <div>
            <h1 v-if="confirmada">Tu reserva está confirmada</h1>
            <h1 v-else-if="cancelada">Esta reserva no está vigente</h1>
            <h1 v-else>Estamos confirmando tu pago</h1>

            <p v-if="confirmada">
              Enviamos el detalle y el comprobante a {{ datos.contacto?.correo }}
            </p>
            <p v-else-if="cancelada">
              Se canceló o venció antes de pagarse.
              <RouterLink :to="{ name: 'inicio' }" class="enlace-subrayado">Buscar vuelos</RouterLink>
            </p>
            <p v-else>
              Todavía no recibimos la aprobación del pago. Esta página se actualiza sola.
              <button type="button" class="enlace-subrayado" @click="cargar(true)">Actualizar</button>
            </p>
          </div>
        </header>

        <section class="codigo" aria-labelledby="titulo-codigo">
          <div>
            <p id="titulo-codigo" class="sobretitulo">CÓDIGO DE RESERVA</p>
            <p class="valor">{{ datos.codigoReserva }}</p>
            <p class="ayuda">Úsalo para hacer check-in y gestionar tu viaje.</p>
          </div>
          <button type="button" class="copiar" @click="copiarCodigo">
            {{ copiado ? 'Código copiado' : 'Copiar código' }}
          </button>
        </section>

        <section class="panel" aria-label="Detalle del viaje">
          <header class="trayecto">
            <div>
              <h2>
                {{ primero.origen }} {{ formatearHora(primero.salidaProgramada) }} →
                {{ ultimo.destino }} {{ formatearHora(ultimo.llegadaProgramada) }}
              </h2>
              <p class="subtitulo">
                {{ formatearFechaLarga(primero.salidaProgramada) }} ·
                {{ datos.itinerario.map((t) => t.codigoVuelo).join(' + ') }} · Tarifa {{ datos.pack }}
              </p>
            </div>
            <span v-if="confirmada" class="etiqueta etiqueta-verde">Pago aprobado</span>
            <span v-else-if="!cancelada" class="etiqueta etiqueta-amarilla">Pago pendiente</span>
          </header>

          <div class="tabla-contenedor">
            <table>
              <thead>
                <tr>
                  <th scope="col">Pasajero</th>
                  <th scope="col">Asiento</th>
                  <th scope="col">Equipaje</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="fila in filas" :key="fila.id">
                  <td>{{ fila.nombre }}</td>
                  <td>{{ fila.asiento }}</td>
                  <td>{{ fila.equipaje }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p class="total">
            <span>{{ confirmada ? 'Total pagado' : 'Total a pagar' }}</span>
            <strong>{{ formatearClp(datos.total.totalCLP) }}</strong>
          </p>
        </section>

        <div v-if="confirmada" class="acciones">
          <button type="button" class="boton-azul" :disabled="descargando" @click="descargarComprobante">
            {{ descargando ? 'Descargando…' : 'Descargar comprobante' }}
          </button>
          <RouterLink to="/checkin" class="boton-borde">Ir a check-in</RouterLink>
          <span class="nota">El check-in abre 48 horas antes del vuelo.</span>
        </div>
        <p v-if="errorDescarga" class="aviso aviso-error" role="alert">{{ errorDescarga }}</p>

        <section v-if="confirmada && token" class="cuenta">
          <template v-if="guardadoEnCuenta">
            <p>Listo, este viaje quedó guardado en Mis Viajes.</p>
          </template>
          <template v-else-if="sesion.usuario">
            <p>¿Quieres ver este viaje en Mis Viajes?</p>
            <button type="button" class="enlace-subrayado" :disabled="guardandoEnCuenta" @click="guardarEnMisViajes">
              {{ guardandoEnCuenta ? 'Guardando…' : 'Guardar en Mis Viajes' }}
            </button>
          </template>
          <template v-else>
            <p>¿Quieres ver este viaje en Mis Viajes? Crea una cuenta con tu correo.</p>
            <RouterLink
              :to="{ name: 'inicio-sesion', query: { redirigir: route.fullPath } }"
              class="enlace-subrayado"
            >
              Iniciar sesión / Crear cuenta
            </RouterLink>
          </template>
          <p v-if="errorCuenta" class="mensaje-campo" role="alert">{{ errorCuenta }}</p>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.estado {
  color: var(--color-texto-suave);
}

.titulo {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 1.5rem 0 1rem;
}

.titulo h1 {
  margin: 0;
  font-size: 1.6rem;
}

.titulo p {
  margin: 0;
  font-size: 0.82rem;
  color: var(--color-texto-suave);
}

.check {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--bandu-verde-suave);
  font-size: 1.3rem;
}

.check.pendiente {
  background: var(--bandu-amarillo-suave);
}

.codigo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  background: var(--bandu-azul);
  color: #fff;
  border-radius: var(--bandu-radio-panel);
  padding: 1.5rem 1.75rem;
  margin-bottom: 1rem;
}

.codigo p {
  margin: 0;
}

.sobretitulo {
  font-size: 0.7rem;
  letter-spacing: 0.08em;
}

.valor {
  font-size: 2.4rem;
  font-weight: 700;
  letter-spacing: 0.3em;
  line-height: 1.3;
}

.ayuda {
  font-size: 0.75rem;
  color: #dbe6fb;
}

.copiar {
  padding: 0.6rem 1.4rem;
  border: none;
  border-radius: 999px;
  background: #fff;
  color: var(--bandu-azul);
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
}

.copiar:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
}

.trayecto {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--color-borde);
  margin-bottom: 0.75rem;
}

.trayecto h2 {
  margin: 0;
}

.subtitulo {
  margin: 0.15rem 0 0;
  font-size: 0.75rem;
  color: var(--color-texto-suave);
}

.tabla-contenedor {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

th {
  text-align: left;
  font-size: 0.65rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--color-texto-suave);
  font-weight: 500;
  padding: 0 1rem 0.4rem 0;
}

td {
  padding: 0.3rem 1rem 0.3rem 0;
}

.total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 0.75rem 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid var(--color-borde);
  font-weight: 600;
  font-size: 0.85rem;
}

.total strong {
  color: var(--bandu-azul);
  font-size: 1.3rem;
}

.acciones {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.nota {
  font-size: 0.75rem;
  color: var(--color-texto-suave);
}

.cuenta {
  border: 1.5px dashed #8e8e93;
  border-radius: 12px;
  padding: 0.9rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  font-size: 0.82rem;
}

.cuenta p {
  margin: 0;
}

.aviso {
  margin: 1rem 0;
}
</style>
