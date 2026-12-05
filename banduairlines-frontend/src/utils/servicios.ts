import type { ServicioIncluido } from '@/types/reserva'

/** Texto corto para las etiquetas verdes de "incluido en tu tarifa". */
export function etiquetaIncluido(incluido: ServicioIncluido): string {
  switch (incluido.tipo) {
    case 'ARTICULO_PERSONAL':
      return 'Artículo personal'
    case 'EQUIPAJE_CABINA':
      return 'Equipaje de cabina'
    case 'EQUIPAJE_BODEGA':
      return `${incluido.cantidad} × ${incluido.descripcion}`
    default:
      return incluido.descripcion
  }
}
