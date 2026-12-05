<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'

import EncabezadoSitio from '@/components/EncabezadoSitio.vue'
import PieSitio from '@/components/PieSitio.vue'

const route = useRoute()
const anchoCompleto = computed(() => route.meta.anchoCompleto === true)
</script>

<template>
  <EncabezadoSitio />
  <main :class="anchoCompleto ? 'principal-completo' : 'contenedor'">
    <RouterView />
  </main>
  <PieSitio />
</template>
