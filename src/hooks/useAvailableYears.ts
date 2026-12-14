/**
 * Años para los chips de filtro rápido (Gestión, Pedidos, Presupuestos y
 * Cobros): el año anterior, el actual y dos para adelante (las bodas se
 * reservan con mucha anticipación).
 *
 * El año anterior hace falta porque en enero los eventos del año que
 * terminó siguen pendientes de cobro y de consulta (diagnóstico del
 * 2026-12-14: 744 eventos en 2026).
 *
 * No se calcula con el min/max de event_date: hay fechas mal cargadas
 * (1996, 2030) que agregarían chips inútiles.
 */
export function useAvailableYears() {
    const currentYear = new Date().getFullYear()
    const years = [currentYear - 1, currentYear, currentYear + 1, currentYear + 2]

    return { years }
}
