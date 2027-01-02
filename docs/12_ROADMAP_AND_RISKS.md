# 12 — Roadmap and Risks (`Calendar System`)

- **Versión:** 1.0 (base del MVP)

## 1. Fases del MVP

Cada fase termina en algo ejecutable y probado, con su propia rama y PR.

| Fase | Entrega | Criterio de salida |
|---|---|---|
| F0 | Documentación base | PR fusionada |
| F1 | Esqueleto: backend, frontend, base de datos, migraciones, calidad | En `localhost`, página con los temas base que consulta `/health/ready`, en tamaños de teléfono y escritorio |
| F2 | Identidad, usuarios, datos y marca de la empresa | TC-AUTH, TC-CLI, TC-BRAND, TC-HELP y mapa de permisos por rol en verde |
| F3 | Catálogo: calendarios, recursos, horario semanal, campos y plantillas de rubro | Un rubro configurado por interfaz; TC-CAT en verde |
| F4 | Bloqueos, motor de cupos y próximo cupo | TC-AVL y TC-DST en verde |
| F5 | Reservas, concurrencia, flujo del día, reservas afectadas y confirmación | TC-BOOK, TC-FORM, TC-CONC y TC-FLOW en verde |
| F6 | Agenda, búsqueda, vista de sala, animaciones y accesibilidad | E2E en tres motores y TC-UI en verde |
| F7 | Endurecimiento: HTTPS en LAN, respaldo, guía de despliegue y actualización | Dos instancias desplegadas; una actualizada sin afectar la otra |

La interfaz de cada función se construye junto con su API; F6 reúne la agenda completa.

El botón de ayuda y el filtrado por permisos se construyen en F2. Desde entonces, cada fase entrega los artículos de sus funciones, y en F7 se revisa el manual completo con cada rol.

F2 se entrega en tres PR: **acceso** (RF-01, RF-02, RF-19), **usuarios y empresa** (RF-03, RF-04) y **marca y ayuda** (RF-20 a RF-22, RF-28).

F3 se entrega en dos PR: **calendarios, recursos y horario semanal** (RF-05 a RF-07) y **campos extra y plantillas de rubro** (RF-09, RF-25).

F4 agregó la pantalla `/cupos` para consultar disponibilidad. F5 la reemplaza por `/reservas/nueva`, con la misma búsqueda.

F5 se entrega en dos PR: **reservas** (RF-11, RF-13, RF-14, RF-16) y **flujo del día, cierre, confirmación y reservas afectadas** (RF-15, RF-24, RF-27 y lo pendiente de RF-04 y RF-06 a RF-08). Los botones del flujo del día están en el detalle de la reserva; F6 los lleva a la agenda.

F6 se entrega en dos PR: **agenda y búsqueda** (RF-12, RF-18) y **vista de sala, animaciones y accesibilidad** (RF-17, RNF-01, RNF-02, RNF-03, RNF-11).

La revisión de accesibilidad de F6 combina el análisis automático (axe) con un recorrido por teclado, títulos y ancho de 320 px. Queda pendiente probarla con un lector de pantalla.

Después de F6 se agregó una **revisión de diseño y reportes**, antes de F7: menú lateral, rediseño de todas las pantallas, panel de inicio (RF-29), reportes con exportación (RF-30) y mejoras de velocidad. Los reportes estaban previstos para después del MVP y se adelantaron porque permiten mostrar el valor del sistema a una empresa.

Antes de F7 se agregó además la mejora de **usuarios y seguridad** (RF-31): roles propios, más control sobre las cuentas, reglas de seguridad, sesiones, registro de actividad y reglas por defecto (RF-32 a RF-35). La verificación en dos pasos queda para más adelante.

### Requisitos por fase

| Fase | Funcionales | No funcionales |
|---|---|---|
| F1 | RF-23 | RNF-05, RNF-10 |
| F2 | RF-01 a RF-04, RF-19 a RF-22, RF-28 | RNF-07 |
| F3 | RF-05, RF-06, RF-07, RF-09, RF-25 | — |
| F4 | RF-08, RF-10, RF-26 | — |
| F5 | RF-11, RF-13 a RF-16, RF-24, RF-27 | — |
| F6 | RF-12, RF-17, RF-18 | RNF-01, RNF-02, RNF-03, RNF-11 |
| Revisión | RF-29 a RF-35 | — |
| F7 | — | RNF-04, RNF-06, RNF-08, RNF-09 |

Los no funcionales se cuidan desde F1; la tabla indica cuándo se verifican por completo.

Partes que se completan en F5, porque necesitan reservas:

- Informar reservas afectadas por horarios, bloqueos, desactivaciones y zona horaria (RF-04, RF-06, RF-07, RF-08).
- Descontar reservas de los cupos (RF-10, RF-26). El motor ya las recibe y se prueba con ellas en F4.
- Validar los valores de los campos extra (TC-FORM).
- Comprobar que cada plantilla permite reservar (TC-CAT).

## 2. Después del MVP (sin compromiso)

1. Empaquetado en contenedor y despliegue en servidor.
2. Notificaciones por correo (requiere agregar un correo opcional a los usuarios).
3. Acceso directo con ícono en teléfono o escritorio (PWA).
4. Rol profesional limitado a su propia agenda.
5. Herramientas para solicitudes sobre datos personales.
6. Reservas recurrentes y multi-recurso.
7. Sucursales con personal separado.
8. Cupos con capacidad para varios inscritos, como clases grupales.
9. Reservas de varios días, como arriendos.
10. Portal público de reserva.
11. Antes de vender: despliegue y actualización automatizados, inventario de instancias, respaldos automáticos, monitoreo, licencia y soporte, términos y política de privacidad.
12. Verificación en dos pasos al ingresar.

## 3. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Instancias en versiones distintas o sin parches | Alto | Versiones etiquetadas, un solo procedimiento, inventario por cliente |
| El costo de operar crece con cada cliente | Medio | Automatizar despliegue, respaldo y actualización |
| Errores de zona horaria | Alto | Motor puro, casos DST, `tzdata` actualizado |
| Cambio oficial del horario chileno | Medio | Actualizar `tzdata` y revisar reservas futuras |
| HTTP sin cifrar en LAN | Alto | HTTPS obligatorio fuera de `localhost` |
| Pérdida de datos en un solo equipo | Alto | `pg_dump` programado, copia en otro dispositivo, ensayo de restauración |
| Alcance creciente | Medio | Exclusiones explícitas en `01`; si una fase se alarga, primero se posponen los requisitos S |
| Manual desactualizado | Medio | Parte de la definición de terminado y TC-HELP |
| Navegadores antiguos en televisores | Bajo | Requisitos mínimos publicados |
| Fallas propias de teléfonos reales, no visibles al emular | Medio | Pruebas en tres motores; limitación registrada en `10` |
| Tratamiento de datos sensibles | Alto | Ver `04` §6 antes de usar datos reales |

## 4. Preguntas abiertas antes de comercializar

No bloquean el MVP:

- ¿Las instancias se alojan en servidores propios o del cliente? Cambia el soporte, los respaldos, el contrato y la responsabilidad sobre los datos.
- ¿Qué rubro se ataca primero? Conviene validar con usuarios reales antes de agregar funciones.
- ¿El nombre "Calendar System" sirve como marca comercial?
