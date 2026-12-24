export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const text = (iso, options) => new Date(`${iso}T12:00`).toLocaleDateString('es-ES', options);

/** «22 dic», y con el año si no es el actual. */
export const shortDate = (iso) => text(iso, { day: 'numeric', month: 'short', ...(Number(iso.slice(0, 4)) === new Date().getFullYear() ? {} : { year: 'numeric' }) });

/** «mar, 22 dic» */
export const dayDate = (iso) => text(iso, { weekday: 'short', day: 'numeric', month: 'short' });

/** «mar, 22 dic 2026»: en la lista de sesiones no puede haber dudas de qué día fue. */
export const fullDate = (iso) => text(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
