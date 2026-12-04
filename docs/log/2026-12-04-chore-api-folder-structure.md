# chore(api): organize existing api modules into role-based subfolders

Autor: Fabian

## Historial

- 2026-12-04: Reorganización de los módulos existentes de `apps/api/src/` (`auth/`, `tenancy/` y `db/`) en subcarpetas por rol (`constants/`, `config/`, `controllers/`, `decorators/`, `guards/`, `helpers/`, `interfaces/`, `middlewares/`, `providers/`, `repositories/`, `services/`, `cli/`), manteniendo `*.module.ts` y `db/schema/` en su sitio y dejando todos los `*.service.ts` limpios (sin declaraciones de tipos, interfaces, constantes o helpers por encima de `@Injectable()`). Se actualizaron `apps/api/package.json` (`db:*` CLI scripts), `apps/api/vitest.config.coverage.ts` y los imports de pruebas en `apps/api/test/`.

## Pendientes

- Ninguno dentro de este refactor (nota: el PR #149 de `feat/clients` agrega `apps/api/src/clients/` ya bajo la misma convención y puede requerir rebase trivial según el orden de merge).
