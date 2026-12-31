# 01 — Product Charter and Scope (`Calendar System`)

- **Proyecto:** Calendar System (*Professional Calendar & Scheduling Platform*)
- **Autor:** Jonathan Esteban Castro Iriarte
- **Estado:** Borrador para revisión y aprobación en `docs/project-planning`
- **Entorno objetivo:** Local-first en Windows (sin cloud, sin Docker, sin servicios externos de pago)

## 1. Propósito y visión

Calendar System es una plataforma multiempresa, configurable y reutilizable para gestionar calendarios, disponibilidad, recursos y agendamientos. No busca ser una agenda personal básica, sino un motor central adaptable a distintos rubros mediante parámetros administrativos sin alterar el código fuente.

Escenarios contemplados sobre el mismo núcleo:
- Clínicas veterinarias.
- Centros médicos.
- Empresas logísticas (por ejemplo, recepción de mercancía en andenes de bodega).
- Recintos deportivos (por ejemplo, reserva de canchas).
- Gestión de agendas ejecutivas o departamentales (por ejemplo, secretaría y jefaturas).

## 2. Principios rectores

- **Local-first con rigor técnico:** Ejecución local en PC/notebook sin depender de infraestructura cloud ni servicios de terceros.
- **Multiempresa desde el inicio:** Separación lógica por `organization_id` en el backend y en los índices compuestos de PostgreSQL (opción A: sin Row-Level Security en el MVP para evitar complejidad operativa temprana).
- **Motor antes que interfaz:** La integridad de intervalos, concurrencia y transaccionalidad precede al diseño detallado de pantallas.
- **Trazabilidad:** Cada requisito relevante debe vincularse a reglas de negocio, endpoints/tablas y pruebas automatizadas.

## 3. Stack frontend de referencia

- **Base prevista:** React + Vite + **Tailwind CSS** (compilación local en *build*, sin dependencia de servicios externos ni costos).
- **Uso esperado:** Tokens de tema claro y oscuro, utilidades *responsive* (escritorio, tablet, móvil y TV de sala) y capas CSS base mínimas donde convenga control explícito.

## 4. Alcance del MVP

### Incluido
- **Gestión multiempresa:** Alta/administración básica de organizaciones y aislamiento por `organization_id`.
- **Usuarios, roles y permisos (RBAC):** Control de acceso por organización y endpoint (administrador, supervisor, operador/profesional, solicitante — sujeto a refinamiento en `04_ROLES_AND_SECURITY.md`).
- **Calendarios y zonas horarias:** Zona horaria base por defecto `America/Santiago`, configurable por calendario (almacenamiento en UTC en base de datos).
- **Recursos y bloques parametrizables:** Reserva de 1 recurso principal por cita/operación, con configuración de duración, intervalos, pausas y cantidad de bloques/horas consecutivas permitidas (por ejemplo, 1, 2 o 3 bloques en un andén).
- **Formularios configurables acotados:** Mínimo de 3 campos núcleo obligatorios (calendario/recurso, inicio, fin) y máximo de 10 a 15 campos extra por configuración con tipos acotados (texto, número, selección, booleano, fecha).
- **Ciclo de vida y políticas de cambio:** Estados de reserva y ventana mínima de cancelación/reprogramación configurable (por ejemplo, 24 horas o 2 horas antes del inicio).
- **Interfaz responsive y temas:** Soporte para modo claro y modo oscuro desde el inicio, adaptable a escritorio, tablet, móvil y vistas de pantalla/TV de sala.

### Excluido del MVP
- Despliegue en nube (AWS, Azure, GCP), Docker o Kubernetes.
- Envíos externos de correo, SMS, WhatsApp o notificaciones push de terceros.
- Pasarelas de pago, cobros, multas o cálculo financiero de reembolsos.
- Reservas multi-recurso atómicas de N recursos simultáneos en una sola operación (queda como evolución posterior).
- Row-Level Security (RLS) en PostgreSQL en la primera iteración.

## 5. Supuestos y decisiones pendientes

- **Supuestos:**
  - El motor de disponibilidad y las restricciones transaccionales en PostgreSQL son la fuente de verdad frente a carreras concurrentes.
  - Los perfiles por rubro se expresan como configuraciones/plantillas sobre el mismo modelo, no como sistemas separados.
- **Decisiones pendientes (para documentos posteriores):**
  - Estrategia exacta de sesión/autenticación local (cookie `HttpOnly` vs. JWT).
  - Mecanismo final de exclusión/bloqueo concurrente en PostgreSQL (`SELECT ... FOR UPDATE` + restricción de exclusión).
  - Límite exacto final de campos extra (10 vs. 15) y reglas de recurrencia/excepciones.