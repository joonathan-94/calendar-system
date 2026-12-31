# ADR-0011 — Marca configurable por la empresa

- **Estado:** Aceptado para MVP
- **Fecha:** 2026-12-31
- **Decisores:** Jonathan Esteban Castro Iriarte

## Contexto

Cada cliente tiene su propia instancia (ADR-0001) y espera verla con su identidad. Hacerlo en el código crearía una versión por cliente, y hacerlo con variables de entorno exigiría intervenir el servidor para cada cambio.

## Decisión

1. El `admin` configura logo, icono, color, tema inicial y mensaje de ingreso desde la web, con vista previa.
2. Las opciones se guardan en `company_settings` y las imágenes en `brand_assets`, dentro de PostgreSQL: el backend sigue sin escribir en disco y el respaldo incluye la marca.
3. Se guarda un solo color. El frontend deriva las variantes de cada tema ajustando la luminosidad hasta cumplir contraste AA.
4. Los colores de estado son fijos, para que una marca roja o verde no se confunda con un significado.
5. Las imágenes se validan por contenido y se vuelven a codificar. No se acepta SVG.

## Alternativas consideradas

- **CSS personalizado por cliente:** rompe accesibilidad y actualizaciones, y abre riesgos de seguridad.
- **Elegir cada color por separado:** más opciones, pero fácil de dejar ilegible.
- **Imágenes en disco:** complica respaldo, varios procesos y contenedores.

## Consecuencias

- **Positivas:** un solo código para todos; el cliente cambia su marca sin ayuda ni nuevo despliegue.
- **Negativas:** personalización acotada (sin tipografías ni diseños propios); un logo solo disponible en SVG debe convertirse.
