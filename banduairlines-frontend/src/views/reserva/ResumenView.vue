<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ErrorApi } from '@/api/http'
import ModalCambioPrecio from '@/components/reserva/ModalCambioPrecio.vue'
import PasosReserva from '@/components/reserva/PasosReserva.vue'
import { useReservaStore } from '@/stores/reserva'
import {
  formatearClp,
  formatearFechaLarga,
  formatearHora,
  formatearPeso,
} from '@/utils/formato'

const reserva = useReservaStore()
const router = useRouter()

const cargando = ref(true)
const errorCarga = ref('')

const codigo = ref('')
const aplicando = ref(false)
const mensajePromocion = ref('')
const promocionOk = ref(false)

const procesando = ref(false)
const errorPago = ref('')
const cambioPrecio = ref<{
  tarifaAnterior: number
  tarifaNueva: number
  totalAnterior: number
  totalNuevo: number
} | null>(null)

onMounted(async () => {
  try {
    // Trae el estado real del servidor: el total que se muestra es el que se va a cobrar.
    await reserva.refrescar()
    codigo.value = reserva.promocion?.codigo ?? ''
  } catch (causa) {
    errorCarga.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos cargar el resumen de tu compra.'
  } finally {
    cargando.value = false
  }
})

const datos = computed(() => reserva.reserva)
const primero = computed(() => datos.value?.itinerario[0])
const ultimo = computed(() => datos.value?.itinerario[datos.value.itinerario.length - 1])
const lineas = computed(() => reserva.total?.lineas ?? [])

function nombreServicio(servicioId: string): string {
  return reserva.catalogo?.disponibles.find((s) => s.servicioId === servicioId)?.nombre ?? 'Servicio'
}

function adicionales(indice: number): string {
  const p = reserva.pasajeros[indice]
  if (!p) return ''
  const partes = Object.entries(p.servicios)
    .filter(([, cantidad]) => cantidad > 0)
    .map(([id, cantidad]) => `${cantidad} × ${nombreServicio(id)}`)
  return partes.length > 0 ? partes.join(' + ') : 'Sin adicionales'
}

function asientosDe(indice: number): string {
  const p = reserva.pasajeros[indice]
  if (!p) return ''
  if (p.tipo === 'BEBE') return 'En brazos'
  const codigos = Object.values(p.asientos)
  return codigos.length > 0 ? codigos.join(' · ') : 'Por asignar'
}

async function aplicarCodigo() {
  if (!codigo.value.trim()) return
  aplicando.value = true
  mensajePromocion.value = ''
  try {
    await reserva.aplicarPromocion(codigo.value)
    promocionOk.value = true
    mensajePromocion.value = `Código ${reserva.promocion?.codigo ?? ''} aplicado.`
  } catch (causa) {
    promocionOk.value = false
    mensajePromocion.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos validar el código. Intenta de nuevo.'
  } finally {
    aplicando.value = false
  }
}

async function quitarCodigo() {
  aplicando.value = true
  mensajePromocion.value = ''
  try {
    await reserva.quitarPromocion()
    codigo.value = ''
  } catch (causa) {
    promocionOk.value = false
    mensajePromocion.value =
      causa instanceof ErrorApi ? causa.message : 'No pudimos quitar el código.'
  } finally {
    aplicando.value = false
  }
}

function montoTarifa(): number {
  return reserva.total?.lineas.find((l) => l.concepto === 'TARIFA')?.montoCLP ?? 0
}

const MENSAJES_PAGO: Record<string, string> = {
  RESERVA_EXPIRADA: 'Tu compra venció y liberamos lo que tenías retenido. Vuelve a buscar el vuelo.',
  SIN_DISPONIBILIDAD: 'Algo de tu selección ya no está disponible. Revisa tus asientos y vuelve a intentar.',
  DATOS_INCOMPLETOS: 'Faltan datos de los pasajeros o del contacto. Complétalos para continuar.',
  ESTADO_INVALIDO: 'Esta reserva ya no se puede pagar.',
}

async function irAlPago() {
  if (!reserva.total || reserva.reservaId === null) return
  procesando.value = true
  errorPago.value = ''
  const totalAnterior = reserva.total.totalCLP
  const tarifaAnterior = montoTarifa()
  try {
    const pago = await reserva.iniciarPago(totalAnterior)
    cambioPrecio.value = null
    if (pago.urlPago) {
      // Pasarela de pago (Flow). Al volver, PAGOS debe dejar al pasajero en /reserva/confirmacion/:id.
      window.location.assign(pago.urlPago)
    } else {
      await router.push({ name: 'reserva-confirmacion', params: { idReserva: reserva.reservaId } })
    }
  } catch (causa) {
    if (!(causa instanceof ErrorApi)) throw causa
    if (causa.code === 'PRECIO_CAMBIADO') {
      // El backend ya guardó los precios vigentes: traemos el total nuevo y pedimos que lo acepte.
      try {
        await reserva.refrescar()
        cambioPrecio.value = {
          tarifaAnterior,
          tarifaNueva: montoTarifa(),
          totalAnterior,
          totalNuevo: reserva.total?.totalCLP ?? totalAnterior,
        }
      } catch {
        errorPago.value = causa.message
      }
    } else {
      errorPago.value = MENSAJES_PAGO[causa.code] ?? causa.message
    }
  } finally {
    procesando.value = false
  }
}

function rechazarNuevoPrecio() {
  cambioPrecio.value = null
  void router.push({ name: 'reserva-equipaje' })
}
</script>

<template>
  <div class="fondo-flujo">
    <div v-if="datos && primero && ultimo && reserva.total" class="flujo">
      <PasosReserva :actual="4" />

      <div class="flujo-columnas">
        <section>
          <h1 class="flujo-titulo">Revisa y confirma tu compra</h1>
          <p class="flujo-subtitulo">Verifica que todo esté correcto antes de ir al pago.</p>

          <p v-if="errorCarga" class="aviso aviso-error" role="alert">{{ errorCarga }}</p>

          <section class="panel" aria-labelledby="titulo-vuelo">
            <header class="cabecera">
              <h2 id="titulo-vuelo">Vuelo</h2>
              <RouterLink :to="{ name: 'inicio' }" class="enlace-subrayado">Cambiar</RouterLink>
            </header>
            <p
              v-for="tramo in datos.itinerario"
              :key="tramo.tramoId"
              class="linea"
            >
              {{ tramo.origen }} {{ formatearHora(tramo.salidaProgramada) }} →
              {{ tramo.destino }} {{ formatearHora(tramo.llegadaProgramada) }} ·
              {{ formatearFechaLarga(tramo.salidaProgramada) }} · {{ tramo.codigoVuelo }}
            </p>
            <p class="nota">Tarifa {{ datos.pack }}</p>
          </section>

          <section class="panel" aria-labelledby="titulo-pasajeros">
            <header class="cabecera">
              <h2 id="titulo-pasajeros">Pasajeros, asientos y equipaje</h2>
              <RouterLink :to="{ name: 'reserva-pasajeros' }" class="enlace-subrayado">Editar</RouterLink>
            </header>
            <div class="tabla-contenedor">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Pasajero</th>
                    <th scope="col">Documento</th>
                    <th scope="col">Asiento</th>
                    <th scope="col">Adicionales</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(p, i) in reserva.pasajeros" :key="p.ref">
                    <td>{{ p.nombres }} {{ p.apellidos }}</td>
                    <td>{{ p.tipoDocumento === 'RUT' ? 'RUT' : p.tipoDocumento === 'PASAPORTE' ? 'Pasaporte' : 'Doc.' }} {{ p.numeroDocumento }}</td>
                    <td>{{ asientosDe(i) }}</td>
                    <td :class="{ suave: adicionales(i) === 'Sin adicionales' }">
                      {{ p.tipo === 'BEBE' ? '—' : adicionales(i) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="panel" aria-labelledby="titulo-contacto">
            <header class="cabecera">
              <h2 id="titulo-contacto">Contacto</h2>
              <RouterLink :to="{ name: 'reserva-pasajeros' }" class="enlace-subrayado">Editar</RouterLink>
            </header>
            <p class="linea">{{ datos.contacto?.correo }} · {{ datos.contacto?.telefono }}</p>
          </section>

          <section class="panel" aria-labelledby="titulo-promocion">
            <h2 id="titulo-promocion">¿Tienes un código promocional?</h2>
            <form class="promocion" @submit.prevent="aplicarCodigo">
              <label class="campo">
                <span>Código</span>
                <input
                  v-model.trim="codigo"
                  type="text"
                  maxlength="30"
                  placeholder="Ej: VERANO26"
                  autocomplete="off"
                  :disabled="reserva.promocion !== null"
                />
              </label>
              <button
                v-if="reserva.promocion"
                type="button"
                class="boton-borde"
                :disabled="aplicando"
                @click="quitarCodigo"
              >
                Quitar
              </button>
              <button v-else type="submit" class="boton-borde" :disabled="aplicando || !codigo.trim()">
                {{ aplicando ? 'Aplicando…' : 'Aplicar' }}
              </button>
            </form>
            <p
              v-if="mensajePromocion"
              class="mensaje-promocion"
              :class="promocionOk ? 'ok' : 'error-promo'"
              role="status"
            >
              {{ mensajePromocion }}
            </p>
          </section>

          <div class="acciones-flujo">
            <RouterLink :to="{ name: 'reserva-equipaje' }" class="boton-borde">Volver</RouterLink>
          </div>
        </section>

        <aside class="panel total" aria-labelledby="titulo-total">
          <h2 id="titulo-total">Detalle del total</h2>
          <dl>
            <div v-for="linea in lineas" :key="linea.concepto" :class="{ descuento: linea.concepto === 'DESCUENTO' }">
              <dt>{{ linea.descripcion }}</dt>
              <dd>{{ formatearPeso(linea.montoCLP) }}</dd>
            </div>
          </dl>
          <p class="monto">
            <span>Total a pagar</span>
            <strong>{{ formatearClp(reserva.total.totalCLP) }}</strong>
          </p>
          <button
            type="button"
            class="boton-azul pagar"
            :disabled="procesando || cargando"
            @click="irAlPago"
          >
            {{ procesando ? 'Verificando…' : 'Continuar al pago' }}
          </button>
          <p v-if="errorPago" class="aviso aviso-error" role="alert">{{ errorPago }}</p>
          <p class="legal">
            Pagarás en una plataforma segura. Al continuar aceptas las condiciones de la tarifa
            {{ datos.pack }}.
          </p>
        </aside>
      </div>
    </div>

    <ModalCambioPrecio
      v-if="cambioPrecio"
      :cambio="cambioPrecio"
      :procesando="procesando"
      @aceptar="irAlPago"
      @rechazar="rechazarNuevoPrecio"
    />
  </div>
</template>

<style scoped>
.cabecera {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
}

.cabecera h2 {
  margin-bottom: 0.6rem;
}

.linea {
  margin: 0 0 0.25rem;
  font-size: 0.85rem;
}

.nota {
  margin: 0.4rem 0 0;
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
  padding: 0 0.75rem 0.4rem 0;
  border-bottom: 1px solid var(--color-borde);
}

td {
  padding: 0.35rem 0.75rem 0.1rem 0;
  white-space: nowrap;
}

.suave {
  color: var(--color-texto-suave);
}

.promocion {
  display: flex;
  align-items: flex-end;
  gap: 1rem;
}

.promocion .campo {
  flex: 1;
}

.mensaje-promocion {
  margin: 0.6rem 0 0;
  font-size: 0.78rem;
}

.ok {
  color: var(--color-exito);
}

.error-promo {
  color: var(--bandu-rojo);
}

.total {
  position: sticky;
  top: 1rem;
}

.total dl {
  margin: 0;
  display: grid;
  gap: 0.5rem;
  font-size: 0.8rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--color-borde);
}

.total dl div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

dt,
dd {
  margin: 0;
}

.descuento dd {
  color: var(--color-exito);
}

.monto {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 0.8rem 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.monto strong {
  color: var(--bandu-azul);
  font-size: 1.3rem;
}

.pagar {
  width: 100%;
}

.legal {
  margin: 0.75rem 0 0;
  font-size: 0.68rem;
  color: var(--color-texto-suave);
}

.aviso {
  margin: 0.75rem 0 0;
}
</style>
