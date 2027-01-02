# 11 — Engineering and Git Workflow (`Calendar System`)

- **Versión:** 1.0 (base del MVP)

## 1. Entorno

| Herramienta | Versión |
|---|---|
| Python | 3.12 o superior |
| pip | el incluido con Python, en `backend/.venv` |
| Node | 26 LTS |
| PostgreSQL | 16 o superior |
| Git | actual |

Los comandos documentados funcionan en Git Bash, Linux y macOS. Las rutas en el código se construyen de forma portable, sin separadores fijos. Los archivos se guardan con fin de línea `LF` (`.gitattributes`).

## 2. Flujo de Git

- `main` siempre estable; no se hace push directo.
- Una rama por entrega: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `test/…`.
- [Conventional Commits](https://www.conventionalcommits.org/): `tipo: descripción`, commits pequeños y coherentes.
- Todo cambio entra por Pull Request con título y descripción en español.
- Después del merge se eliminan la rama remota y la local.
- Cada entrega a clientes es una etiqueta `vMAYOR.MENOR.PARCHE`. No hay ramas ni versiones por cliente.

## 3. Calidad

| Área | Herramienta |
|---|---|
| Formato y análisis Python | Ruff |
| Tipos Python | mypy sobre `domain` y `application` |
| Frontend | ESLint, Prettier, `tsc --noEmit` |
| Pruebas | ver `10` |
| Dependencias | versiones fijas en `requirements*.txt` y `package-lock.json`; `pip-audit`, `npm audit` |

`python scripts/check.py` ejecuta todas las comprobaciones, y se usa antes de cada PR. La integración continua automática queda aplazada.

## 4. Definición de terminado

- Cumple el requisito y sus reglas `DR`.
- Pruebas nuevas y existentes en verde.
- Migración incluida y reversible cuando cambia el esquema.
- Sin secretos ni datos reales.
- Funciona en tamaños de escritorio y teléfono (emulado, ver `10`).
- Documentación afectada actualizada en el mismo PR.
- Artículo del manual de usuario creado o actualizado cuando cambia algo que la persona ve.

## 5. Decisiones de arquitectura

Una decisión relevante y costosa de revertir se registra en `docs/ADR/NNNN-titulo.md` (contexto, decisión, alternativas, consecuencias). Un ADR publicado en `main` no se reescribe: se reemplaza por otro que lo referencia. Para corregir un dato sin cambiar la decisión se agrega al final una nota fechada.

## 6. Propiedad y licencia

El repositorio no incluye una licencia de código abierto, por lo que se reservan todos los derechos. Antes de agregar una licencia, considerar que se evalúa comercializar el producto.
