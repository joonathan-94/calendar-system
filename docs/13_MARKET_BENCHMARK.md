# 13 — Market Benchmark (`Calendar System`)

- **Consulta:** 31 de diciembre de 2026.
- **Fuentes:** páginas publicadas por cada proveedor, salvo donde se indica.
- **Límites:** "No indicado" significa que la página consultada no lo menciona, no que el producto carezca de la función. Precios y funciones cambian; confirmar antes de decidir.

## 1. Productos revisados

| Producto | Segmento | Reserva pública | Recordatorios | Pagos en línea | Autoalojable | Precio de entrada |
|---|---|---|---|---|---|---|
| [AgendaPro](https://agendapro.com/cl/planes) | belleza, bienestar y salud | Sí | WhatsApp y correo | Sí | No indicado | $15.900 CLP + IVA al mes, 1 profesional |
| [Encuadrado](https://www.encuadrado.com/precio) | salud independiente y centros | Sí | WhatsApp y correo | Sí | No indicado | 0,6 UF + IVA al mes |
| [Reservo](https://reservo.cl) | profesionales y centros de salud | No indicado | No indicado | Menciona pagos, sin detalle | No indicado | No indicado |
| [Skedda](https://www.skedda.com/pricing) | espacios de trabajo | No indicado | No indicado | No indicado | No indicado | desde $99 al mes (EMEA y APAC) o $249 (EE. UU. y Canadá), pago anual |
| [LibreBooking](https://github.com/LibreBooking/librebooking) | recursos en general | No indicado | No indicado | No indicado | Sí | código abierto (GPL-3.0) |
| [Easy!Appointments](https://easyappointments.org) | citas | Sí | desarrollo de pago | desarrollo de pago | Sí | gratis (GPL-3.0); alojado, €20 al mes |
| [Cal.diy](https://github.com/calcom/cal.diy) | personas y autoalojamiento | No indicado | No indicado | No indicado | Sí | código abierto (MIT); recomendado solo para uso personal |
| **Calendar System (MVP previsto)** | varios rubros, operación interna | No | No | No | Sí, instancia dedicada | sin definir |

### Funciones destacadas

- **AgendaPro:** fichas de clientes, punto de venta, inventario, comisiones, facturación y agentes con IA.
- **Encuadrado:** ficha clínica, recetas, boletas automáticas, paquetes de sesiones y límites diarios.
- **Reservo:** ficha clínica electrónica y asistente con IA.
- **Skedda:** planos interactivos, cupos, márgenes entre reservas, aprobaciones, registro de llegada y pantallas en tableta.
- **LibreBooking:** lista de espera, cuotas y créditos, reportes de uso.
- **Logística de andenes:** existen productos especializados como Opendock, con autoagendamiento de transportistas ([ficha en Capterra](https://www.capterra.com/p/246239/Opendock/), fuente secundaria).

## 2. Conclusiones

1. En salud y belleza en Chile, la reserva pública, los recordatorios y el pago en línea son habituales. El MVP no tiene ninguno de los tres, así que **no está preparado para competir de frente** en ese segmento.
2. El espacio más cercano es la **agenda interna de recursos** (andenes, salas, equipos, agendas ejecutivas) con instancia y datos propios.
3. Ese espacio tampoco está vacío. La diferencia debe estar en la experiencia en teléfono y sala, la puesta en marcha rápida, el flujo del día y el soporte en español.
4. Para vender en el segmento de citas habrá que sumar reserva pública, recordatorios y pagos, hoy fuera del alcance.
5. No se copia código de proyectos con licencia GPL.

## 3. Lo que se incorpora al MVP

Flujo del día con vista de sala, plantillas por rubro, próximo cupo disponible, confirmación para copiar y marca configurable. Varias existen en otros productos; se busca diferenciarse por el conjunto y su facilidad de uso, no por exclusividad.

## 4. Hipótesis por validar

No se han hecho entrevistas ni pruebas con clientes. Antes de invertir en funciones de un rubro, conversar con algunas personas que agenden a diario en él y observar cómo lo hacen hoy.
