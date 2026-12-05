<template>
  <footer class="pie">
    <div class="pie-contenido">
      <img src="@/assets/logo-banduairlines.svg" alt="BanduAirlines" class="pie-logo" />
      <p>© 2026 BanduAirlines Chile. Universidad de La Frontera, Temuco</p>
    </div>
  </footer>
</template>

<style scoped>
.pie {
  background: var(--color-superficie);
  border-top: 1px solid var(--color-borde);
}

.pie-contenido {
  max-width: 1100px;
  margin: 0 auto;
  padding: 1.75rem 1rem;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.pie-logo {
  height: 28px;
}

p {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-texto-suave);
}
</style>
