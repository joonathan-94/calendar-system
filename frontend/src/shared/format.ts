const LOCALE = 'es-CL'
const whole = new Intl.NumberFormat(LOCALE)
const rate = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 })

/** Cuando no hay con qué calcular un dato. */
export const NO_DATA = '—'

export const formatNumber = (value: number) => whole.format(value)
/** De 0 a 1, como porcentaje. */
export const formatRate = (value: number | null) => (value === null ? NO_DATA : rate.format(value))
