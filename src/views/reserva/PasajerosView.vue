<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ErrorApi } from '@/api/http'
import PasosReserva from '@/components/reserva/PasosReserva.vue'
import ResumenViaje from '@/components/reserva/ResumenViaje.vue'
import { useReservaStore } from '@/stores/reserva'
import { useSesionStore } from '@/stores/sesion'
import type { PasajeroForm, TipoPasajero } from '@/types/reserva'
import { edadEn, formatearRut, limpiarRut, rutValido, tipoSegunEdad } from '@/utils/documento'

type CampoPasajero =
  | 'nombres'
  | 'apellidos'
  | 'fechaNacimiento'
  | 'numeroDocumento'
  | 'refResponsable'
type ErroresPasajero = Partial<Record<CampoPasajero, string>>

const ETIQUETA_TIPO: Record<TipoPasajero, string> = {
  ADULTO: 'Adulto',
  NINO: 'Niño',
  BEBE: 'Bebé',
}

const reserva = useReservaStore()
const sesion = useSesionStore()
const router = useRouter()

const intentado = ref(false)
const enviando = ref(false)
const errorGeneral = ref('')

onMounted(async () => {
  if (!sesion.usuario) return
  reserva.precargarDesdeCuenta(sesion.usuario)
  // Si la compra partió como invitado y luego se inició sesión, queda en Mis Viajes.
  await reserva.asociarCuentaSiCorresponde()
})

const primerTramo = computed(() => reserva.tramos[0])
const fechaVuelo = computed(() => primerTramo.value?.salidaProgramada ?? new Date().toISOString())
const hoy = computed(() => new Date().toISOString().slice(0, 10))

function edadDe(p: PasajeroForm): number | null {
  return edadEn(p.fechaNacimiento, fechaVuelo.value)
}

function validarPasajero(p: PasajeroForm, indice: number): ErroresPasajero {
  const e: ErroresPasajero = {}
  if (!p.nombres.trim()) e.nombres = 'Ingresa los nombres.'
  if (!p.apellidos.trim()) e.apellidos = 'Ingresa los apellidos.'

  if (!p.fechaNacimiento) {
    e.fechaNacimiento = 'Ingresa la fecha de nacimiento.'
  } else {
    const edad = edadDe(p)
    if (edad === null || p.fechaNacimiento >= hoy.value) {
      e.fechaNacimiento = 'La fecha no es válida.'
    } else if (tipoSegunEdad(edad) !== p.tipo) {
      e.fechaNacimiento = `Con ${edad} ${edad === 1 ? 'año' : 'años'} a la fecha del vuelo corresponde ${ETIQUETA_TIPO[tipoSegunEdad(edad)].toLowerCase()}, no ${ETIQUETA_TIPO[p.tipo].toLowerCase()}. Ajusta los pasajeros en la búsqueda.`
    }
  }

  const documento = p.numeroDocumento.trim()
  if (!documento) {
    e.numeroDocumento = 'Ingresa el número de documento.'
  } else if (/^pend-/i.test(documento)) {
    e.numeroDocumento = 'El número de documento no es válido.'
  } else if (p.tipoDocumento === 'RUT' && !rutValido(documento)) {
    e.numeroDocumento = 'El RUT no es válido.'
  } else if (p.tipoDocumento !== 'RUT' && !/^[A-Za-z0-9.-]{4,30}$/.test(documento)) {
    e.numeroDocumento = 'Debe tener entre 4 y 30 letras o números.'
  } else {
    const normalizado = limpiarRut(documento)
    const repetido = reserva.pasajeros.some(
      (otro, j) => j !== indice && limpiarRut(otro.numeroDocumento) === normalizado,
    )
    if (repetido) e.numeroDocumento = 'Este documento ya está en la reserva.'
  }

  if (p.tipo !== 'ADULTO') {
    const responsable = reserva.pasajeros.find((o) => o.ref === p.refResponsable)
    const hayAdultos = reserva.pasajeros.some((o) => o.tipo === 'ADULTO')
    if (!responsable || responsable.tipo !== 'ADULTO') {
      if (p.tipo === 'BEBE' || hayAdultos) e.refResponsable = 'Debes elegir un adulto responsable para continuar.'
    } else if (
      p.tipo === 'BEBE' &&
      reserva.pasajeros.some((o, j) => j !== indice && o.tipo === 'BEBE' && o.refResponsable === p.refResponsable)
    ) {
      e.refResponsable = 'Cada bebé viaja en brazos de un adulto distinto.'
    }
  }
  return e
}

const erroresPasajeros = computed(() => reserva.pasajeros.map((p, i) => validarPasajero(p, i)))

const erroresContacto = computed(() => {
  const e: { correo?: string; telefono?: string } = {}
  const correo = reserva.contacto.correo.trim()
  if (!correo) e.correo = 'Ingresa un correo.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) e.correo = 'El correo no es válido.'
  const telefono = reserva.contacto.telefono.trim()
  if (!telefono) e.telefono = 'Ingresa un teléfono de contacto.'
  else if (!/^\+?[0-9 ]{8,20}$/.test(telefono)) e.telefono = 'Usa entre 8 y 20 dígitos, con + opcional (ej: +56 9 1234 5678).'
  return e
})

const hayErrores = computed(
  () =>
    erroresPasajeros.value.some((e) => Object.keys(e).length > 0) ||
    Object.keys(erroresContacto.value).length > 0,
)

/** Muestra el error solo después del primer intento de continuar. */
function error(indice: number, campo: CampoPasajero): string | undefined {
  return intentado.value ? erroresPasajeros.value[indice]?.[campo] : undefined
}

function errorContacto(campo: 'correo' | 'telefono'): string | undefined {
  return intentado.value ? erroresContacto.value[campo] : undefined
}

const adultos = computed(() =>
  reserva.pasajeros.flatMap((p, indice) => (p.tipo === 'ADULTO' ? [{ ref: p.ref, indice }] : [])),
)

function formatearDocumento(p: PasajeroForm) {
  if (p.tipoDocumento === 'RUT' && p.numeroDocumento.trim()) {
    p.numeroDocumento = formatearRut(p.numeroDocumento)
  }
}

function primerNombre(p: PasajeroForm): string {
  return p.nombres.trim().split(' ')[0] ?? ''
}

async function continuar() {
  intentado.value = true
  errorGeneral.value = ''
  if (hayErrores.value) {
    await nextTick()
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  enviando.value = true
  try {
    await reserva.guardarPasajeros()
    await router.push({ name: 'reserva-asientos' })
  } catch (causa) {
    if (!(causa instanceof ErrorApi)) throw causa
    errorGeneral.value = causa.details.length
      ? `${causa.message} ${causa.details.map((d) => `${d.campo}: ${d.mensaje}`).join(' · ')}`
      : causa.message
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="fondo-flujo">
    <div v-if="reserva.reserva" class="flujo">
      <PasosReserva :actual="1" />

      <div class="flujo-columnas">
        <form novalidate @submit.prevent="continuar">
          <h1 class="flujo-titulo">Datos de los pasajeros</h1>
          <p class="flujo-subtitulo">
            Escríbelos tal como aparecen en el documento con el que viajarán.
          </p>

          <section
            v-for="(pasajero, i) in reserva.pasajeros"
            :key="pasajero.ref"
            class="panel"
            :class="{ 'panel-enfocado': pasajero.tipo !== 'ADULTO' }"
            :aria-labelledby="`titulo-pasajero-${i}`"
          >
            <header class="cabecera">
              <h2 :id="`titulo-pasajero-${i}`">
                Pasajero {{ i + 1 }} ·
                {{ pasajero.tipo === 'ADULTO' ? 'Adulto' : pasajero.tipo === 'NINO' ? 'Menor de edad' : 'Bebé' }}
              </h2>
              <span v-if="pasajero.tipo !== 'ADULTO'" class="etiqueta etiqueta-amarilla">
                Requiere adulto responsable
              </span>
            </header>

            <div class="fila-campos">
              <label class="campo" :class="{ 'campo-error': error(i, 'nombres') }">
                <span>Nombres</span>
                <input
                  v-model.trim="pasajero.nombres"
                  type="text"
                  maxlength="80"
                  autocomplete="off"
                  :aria-invalid="error(i, 'nombres') ? 'true' : undefined"
                />
                <small v-if="error(i, 'nombres')" class="mensaje-campo" role="alert">{{ error(i, 'nombres') }}</small>
              </label>
              <label class="campo" :class="{ 'campo-error': error(i, 'apellidos') }">
                <span>Apellidos</span>
                <input
                  v-model.trim="pasajero.apellidos"
                  type="text"
                  maxlength="80"
                  autocomplete="off"
                  :aria-invalid="error(i, 'apellidos') ? 'true' : undefined"
                />
                <small v-if="error(i, 'apellidos')" class="mensaje-campo" role="alert">{{ error(i, 'apellidos') }}</small>
              </label>
              <label class="campo" :class="{ 'campo-error': error(i, 'fechaNacimiento') }">
                <span>Fecha de nacimiento</span>
                <input
                  v-model="pasajero.fechaNacimiento"
                  type="date"
                  :max="hoy"
                  :aria-invalid="error(i, 'fechaNacimiento') ? 'true' : undefined"
                />
                <small v-if="error(i, 'fechaNacimiento')" class="mensaje-campo" role="alert">{{ error(i, 'fechaNacimiento') }}</small>
              </label>
            </div>

            <div class="fila-campos documento">
              <label class="campo">
                <span>Tipo de documento</span>
                <select v-model="pasajero.tipoDocumento" @change="formatearDocumento(pasajero)">
                  <option value="RUT">RUT</option>
                  <option value="PASAPORTE">Pasaporte</option>
                  <option value="OTRO">Otro</option>
                </select>
              </label>
              <label class="campo" :class="{ 'campo-error': error(i, 'numeroDocumento') }">
                <span>Número de documento</span>
                <input
                  v-model.trim="pasajero.numeroDocumento"
                  type="text"
                  maxlength="30"
                  autocomplete="off"
                  :aria-invalid="error(i, 'numeroDocumento') ? 'true' : undefined"
                  @blur="formatearDocumento(pasajero)"
                />
                <small v-if="error(i, 'numeroDocumento')" class="mensaje-campo" role="alert">{{ error(i, 'numeroDocumento') }}</small>
              </label>
            </div>

            <template v-if="pasajero.tipo !== 'ADULTO'">
              <p class="aviso aviso-info">
                <span aria-hidden="true">ⓘ</span>
                <span v-if="pasajero.tipo === 'NINO'">
                  <template v-if="edadDe(pasajero) !== null">
                    {{ primerNombre(pasajero) || 'El menor' }} tiene {{ edadDe(pasajero) }} años.
                  </template>
                  Elige qué adulto de esta reserva viajará a cargo
                  {{ primerNombre(pasajero) ? 'de ' + primerNombre(pasajero) : 'del menor' }}.
                  Deberá sentarse a su lado en el avión.
                </span>
                <span v-else>
                  Los bebés viajan en brazos de su adulto responsable y no ocupan asiento. Cada bebé
                  necesita un adulto distinto.
                </span>
              </p>
              <label
                class="campo responsable"
                :class="{ 'campo-error': error(i, 'refResponsable') }"
              >
                <span>Adulto responsable</span>
                <select
                  v-model="pasajero.refResponsable"
                  :aria-invalid="error(i, 'refResponsable') ? 'true' : undefined"
                  :aria-describedby="`ayuda-responsable-${i}`"
                >
                  <option :value="null" disabled>Selecciona un adulto</option>
                  <option v-for="adulto in adultos" :key="adulto.ref" :value="adulto.ref">
                    {{ reserva.nombreDe(adulto.indice) }}
                  </option>
                </select>
                <small
                  v-if="error(i, 'refResponsable')"
                  :id="`ayuda-responsable-${i}`"
                  class="mensaje-campo"
                  role="alert"
                  >{{ error(i, 'refResponsable') }}</small
                >
                <small v-else :id="`ayuda-responsable-${i}`" class="ayuda-campo">
                  Solo aparecen los adultos de esta reserva.
                </small>
              </label>
            </template>
          </section>

          <section class="panel" aria-labelledby="titulo-contacto">
            <h2 id="titulo-contacto">Contacto</h2>
            <div class="fila-campos contacto">
              <label class="campo" :class="{ 'campo-error': errorContacto('correo') }">
                <span>Correo electrónico</span>
                <input
                  v-model.trim="reserva.contacto.correo"
                  type="email"
                  maxlength="150"
                  autocomplete="email"
                  :aria-invalid="errorContacto('correo') ? 'true' : undefined"
                />
                <small v-if="errorContacto('correo')" class="mensaje-campo" role="alert">{{ errorContacto('correo') }}</small>
                <small v-else class="ayuda-campo">Aquí te enviamos el código de reserva.</small>
              </label>
              <label class="campo" :class="{ 'campo-error': errorContacto('telefono') }">
                <span>Teléfono</span>
                <input
                  v-model.trim="reserva.contacto.telefono"
                  type="tel"
                  maxlength="20"
                  autocomplete="tel"
                  placeholder="+56 9 1234 5678"
                  :aria-invalid="errorContacto('telefono') ? 'true' : undefined"
                />
                <small v-if="errorContacto('telefono')" class="mensaje-campo" role="alert">{{ errorContacto('telefono') }}</small>
              </label>
            </div>
          </section>

          <p v-if="errorGeneral" class="aviso aviso-error" role="alert">{{ errorGeneral }}</p>

          <div class="acciones-flujo">
            <RouterLink :to="{ name: 'reserva-vuelo' }" class="boton-borde">Volver</RouterLink>
            <button type="submit" class="boton-azul" :disabled="enviando">
              {{ enviando ? 'Guardando…' : 'Continuar a asientos' }}
            </button>
          </div>
        </form>

        <ResumenViaje />
      </div>
    </div>
  </div>
</template>

<style scoped>
.cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.9rem;
}

.cabecera h2 {
  margin: 0;
}

.documento {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.contacto {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-bottom: 0;
}

@media (max-width: 640px) {
  .documento,
  .contacto {
    grid-template-columns: 1fr;
  }
}

.responsable {
  margin-top: 1rem;
}

.aviso {
  margin: 0;
}
</style>
