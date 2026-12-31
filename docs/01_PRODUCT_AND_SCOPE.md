# 01 — Product Charter and Scope (`Calendar System`)

- **Proyecto:** Calendar System (*Professional Calendar & Scheduling Platform*)
- **Autor:** Jonathan Esteban Castro Iriarte
- **Versión:** 1.0 (base del MVP)

## 1. Propósito y visión

Calendar System es una **aplicación web** configurable para gestionar disponibilidad, recursos y reservas. No es una agenda personal: es un motor de agendamiento que se adapta a distintos rubros por configuración, sin cambiar el código. Se entrega como **una instancia por empresa**: cada cliente tiene su propio despliegue y su propia base de datos.

Se usa desde un navegador moderno en cualquier sistema operativo (Windows, macOS, Linux, Android, iOS) y dispositivo (computador, tablet, teléfono, pantalla de sala), sin descargar ni instalar nada.

Escenarios sobre el mismo núcleo:

- Clínicas veterinarias y centros médicos.
- Logística: recepción de carga en andenes.
- Recintos deportivos: canchas.
- Agendas ejecutivas o departamentales.

## 2. Principios

- **Web primero:** una sola aplicación responsive; nada atado a un sistema operativo.
- **Autoalojable y portable:** hoy corre en un equipo local; el diseño permite llevarlo a un servidor o contenedor sin reescribirlo.
- **Una instancia por empresa:** ningún cliente comparte base de datos, secretos ni respaldos con otro.
- **Un solo código:** las diferencias entre clientes son configuración y datos, nunca versiones modificadas.
- **Integridad antes que interfaz:** intervalos, concurrencia y transacciones primero.
- **Vendible a futuro:** dependencias con licencias permisivas y sin servicios de pago obligatorios.
- **Trazabilidad:** cada requisito se vincula con reglas, contratos y pruebas.

## 3. Usuarios

| Perfil | Necesidad |
|---|---|
| Administrador | Configurar la empresa, usuarios, calendarios y recursos. |
| Supervisor | Gestionar disponibilidad y resolver excepciones. |
| Operador | Agendar y atender en el día a día. |
| Solicitante | Agendar para terceros o uso interno y seguir sus reservas. |
| Visor | Mostrar la agenda en una pantalla. |

## 4. Alcance del MVP

### Incluido

- Datos de la empresa, usuarios y permisos por rol.
- Calendarios, recursos (compartibles entre calendarios) y horarios semanales con pausas.
- Color por calendario y margen de preparación entre reservas.
- Bloqueos por días completos o por horas: feriados, vacaciones, mantenciones.
- Plantillas por rubro para configurar un calendario en pocos pasos.
- Búsqueda del próximo cupo disponible entre los recursos de un calendario.
- Zonas horarias IANA con `America/Santiago` por defecto y almacenamiento en UTC.
- Reservas de 1 recurso y 1 o más bloques consecutivos; crear, reprogramar, cancelar, completar y marcar inasistencia. Cada reserva indica el cliente o asunto.
- Atención sin cita previa: el personal puede tomar el cupo en curso.
- Flujo del día: llegó, en atención, terminó.
- Copiar el texto de confirmación y descargar un archivo de calendario (`.ics`).
- Prevención de solapamientos garantizada en base de datos.
- Hasta 10 campos extra por calendario.
- Ventana configurable de cancelación y reprogramación.
- Historial de cambios de cada reserva.
- Interfaz responsive en español, con tema claro y oscuro, y vista de sala.
- Marca configurable por la empresa desde la propia web: logo, icono, color, tema inicial y mensaje de ingreso.
- Ayuda integrada: un botón que abre el manual de usuario según los permisos de cada persona.

### Excluido

- Operar en infraestructura cloud, Docker o Kubernetes (queda preparado, ver `DEPLOYMENT_ARCHITECTURE.md`).
- Envío automático por correo, SMS, WhatsApp o notificaciones push.
- Pagos, multas, reembolsos y suscripciones.
- Varias empresas en un mismo despliegue.
- Sucursales con personal o agendas separadas dentro de una empresa.
- Reserva pública anónima.
- Reservas recurrentes.
- Reservas atómicas de varios recursos.
- Sincronización con calendarios externos (el archivo `.ics` es una copia, no se actualiza solo).
- Uso sin conexión con el servidor.

## 5. Criterios de éxito del MVP

1. Ante solicitudes concurrentes por el mismo cupo, se confirma exactamente una.
2. Ningún usuario ve ni modifica más de lo que permite su rol.
3. Un nuevo rubro se configura sin modificar código.
4. El flujo de agendar funciona en teléfono y escritorio, con teclado y con pantalla táctil.
5. Una instancia nueva se despliega y se actualiza siguiendo la documentación, sin afectar a otras.
