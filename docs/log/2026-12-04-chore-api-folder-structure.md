# chore(api): organize existing api modules into role-based subfolders

Autor: Fabian

## Decisiones

- **D-nueva · Convención de carpetas en NestJS (`apps/api/src/`): raíz para lo que define al módulo, carpetas solo para colecciones y `common/` para lo transversal** — En cada módulo (`auth/`, `tenancy/`, `db/` y módulos de negocio), los archivos principales que lo definen permanecen en la raíz (`*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, opciones y archivos de un solo uso junto a quien los consume), manteniendo cada `*.service.ts` limpio (sin declaraciones ni helpers encima de `@Injectable()`). Las subcarpetas se usan únicamente para colecciones (`guards/`, `decorators/`, `interfaces/`, `cli/`, `schema/`) y lo compartido entre módulos vive en `src/common/`.

## Historial

- 2026-12-04: Reorganización de `auth/`, `tenancy/` y `db/` en `apps/api/src/` siguiendo el punto medio con la guía oficial de NestJS (`guards/`, `decorators/`, `interfaces/`, `db/cli/`, `database.service.ts` separado de `database.module.ts`, `tenancy.cache.ts` junto a `tenancy.service.ts` y constantes/tipos de un solo uso colocados junto a quien los usa), manteniendo `AuthService`, `TenancyService`, `DatabaseService` y `AppService` limpios sin código auxiliar sobre `@Injectable()`. Se actualizaron `apps/api/package.json` (`db:*` CLI scripts), `apps/api/vitest.config.coverage.ts` y los imports en `apps/api/test/`.

## Pendientes

- Ninguno dentro de este refactor (documentar el árbol final en `CLAUDE.md` en el PR de reglas acordadas).
