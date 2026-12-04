# feat(clients): add clients CRUD across db, api and web

Issue: #119 · Autor: Fabian

## Historial

- 2026-12-04: **Clientes (H1-02, #119).**
  - **Base de datos:** tabla `clients` en `apps/api/src/db/schema/clients.ts` y migración `apps/api/drizzle/0001_clients.sql` con `UNIQUE (id, agency_id)` para la llave compuesta de `galleries` (H1-08), índice no único `(agency_id, lower(email))` para detectar correos compartidos sin bloquear familias, columna preparada `whatsapp_opt_in_at`, RLS habilitado y permisos de capa 0 para `app_api` (D60).
  - **Contratos compartidos:** esquemas Zod `CreateClientSchema`, `UpdateClientSchema`, `ClientSchema`, `ClientListResponseSchema` y `DeletedClientResponseSchema` en `@focaldrop/shared`.
  - **API (`apps/api/src/clients/`):** módulo organizado por subcarpetas por rol (`constants/`, `controllers/`, `helpers/`, `interfaces/`, `mappers/`, `pipes/`, `repositories/`, `services/`) con `ClientsRepository` sobre `TenantRepository`, protegido por `AuthGuard`, `TenantGuard` y `RolesGuard`. `owner` y `staff` crean, listan y editan; solo `owner` borra físicamente (`DELETE /admin/clients/:id` responde `409 CLIENT_HAS_GALLERIES` ante `RESTRICT`, y `404` entre agencias).
  - **Panel web:** ruta `/admin/clients` (`ClientsPanel` y `ClientForm`), búsqueda, sugerencia no bloqueante ante correos repetidos, borrado con `ConfirmDialog` solo para `owner` y textos en `apps/web/src/i18n/es-MX.ts`. El enlace en `panelSections` queda en `H1-03` (#120).
  - **Convención en `CLAUDE.md`:** regla para mantener los servicios de NestJS (`*.service.ts`) sin tipos, interfaces ni funciones auxiliares encima de `@Injectable()`.

## Tiempo

- H1-02 (Clientes): estimado 5 h; real ≈ 1.5 h asistidas.

## Pendientes

- **Reorganizar módulos previos de `apps/api/src/`** (`auth/`, `tenancy/`, `db/`, `config/`, `observability/`) con la misma estructura por subcarpetas en un PR aparte.
