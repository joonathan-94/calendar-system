# 12 — Roadmap and Risks (`Calendar System`)

- **Versión:** 1.0 (base del MVP)

## 1. Fases del MVP

Cada fase termina en algo ejecutable y probado, con su propia rama y PR.

| Fase | Entrega | Criterio de salida |
|---|---|---|
| F0 | Documentación base | PR fusionada |
| F1 | Esqueleto: backend, frontend, base de datos, migraciones, calidad | Página con los temas base que consulta `/health/ready` desde otro dispositivo |
| F2 | Identidad, usuarios, datos y marca de la empresa | TC-AUTH, TC-BRAND y matriz de permisos en verde |
| F3 | Catálogo: calendarios, recursos, campos y plantillas de rubro | Un rubro configurado por interfaz |
| F4 | Disponibilidad, bloqueos, motor de cupos y próximo cupo | TC-AVL y TC-DST en verde |
| F5 | Reservas, concurrencia, flujo del día y confirmación | TC-BOOK, TC-CONC y TC-FLOW en verde |
| F6 | Agenda, vista de sala, animaciones y accesibilidad | E2E en tres motores |
| F7 | Endurecimiento: HTTPS en LAN, respaldo, guía de despliegue y actualización | Dos instancias desplegadas; una actualizada sin afectar la otra |

La interfaz de cada función se construye junto con su API; F6 reúne la agenda completa.

El botón de ayuda y el filtrado por permisos se construyen en F2. Desde entonces, cada fase entrega los artículos de sus funciones, y en F7 se revisa el manual completo con cada rol.

## 2. Después del MVP (sin compromiso)

1. Empaquetado en contenedor y despliegue en servidor.
2. Notificaciones por correo.
3. Acceso directo con ícono en teléfono o escritorio (PWA).
4. Rol profesional limitado a su propia agenda.
5. Exportación `.csv` y herramientas de datos personales.
6. Panel de ocupación, inasistencias y cancelaciones.
7. Reservas recurrentes y multi-recurso.
8. Sucursales con personal separado.
9. Portal público de reserva.
10. Antes de vender: despliegue y actualización automatizados, inventario de instancias, respaldos automáticos, monitoreo, licencia y soporte, términos y política de privacidad.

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
| Tratamiento de datos sensibles | Alto | Ver `04` §6 antes de usar datos reales |

## 4. Preguntas abiertas antes de comercializar

No bloquean el MVP:

- ¿Las instancias se alojan en servidores propios o del cliente? Cambia el soporte, los respaldos, el contrato y la responsabilidad sobre los datos.
- ¿Qué rubro se ataca primero? Conviene validar con usuarios reales antes de agregar funciones.
- ¿El nombre "Calendar System" sirve como marca comercial?
