# ADR-0001 — Una instancia dedicada por empresa

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

El producto podría venderse a varias empresas y sus datos pueden incluir información personal y de salud. Si compartieran base de datos, un solo error en un filtro expondría datos de un cliente a otro.

## Decisión

1. Cada instancia atiende a **una sola empresa**.
2. Cada instancia tiene base de datos, usuario de base de datos, secretos, dirección y respaldos propios.
3. El modelo de datos no tiene columna de empresa ni membresías: cada usuario tiene un rol y los datos de la empresa son una única fila de configuración.
4. Hay un solo código y versiones etiquetadas; no se mantienen variantes por cliente.

## Alternativas consideradas

- **Varias empresas en una base, separadas por `organization_id`:** descartado por el riesgo de fuga entre clientes y la complejidad en cada consulta y prueba.
- **La misma separación con Row-Level Security:** reduce el riesgo, pero mantiene datos y fallas compartidos.
- **Columna de empresa con un solo valor, por si acaso:** descartado; complejidad sin uso.

## Consecuencias

- **Positivas:**
  - Un error de la aplicación no puede mostrar datos de otro cliente.
  - Respaldo, restauración y actualización por cliente.
  - El cliente puede alojar su propia instancia.
  - Menos tablas, índices y pruebas.
- **Negativas / Trade-offs:**
  - El costo de operar (servidores, parches, respaldos, monitoreo) crece con cada cliente.
  - Las instancias pueden quedar en versiones distintas.
  - Una vulnerabilidad del código existe en todas y hay que corregirla en cada una.
  - Ofrecer un servicio compartido de autorregistro obligaría a rediseñar el modelo de datos.
  - No hay sucursales con administración separada dentro de una empresa; si se requiere, se agrega como concepto propio.
