# feat(clients): add clients CRUD across db, api and web

Issue: #119 · Autor: Fabian

## Decisiones

- **D-nueva · Validación de entrada en NestJS con `StandardSchemaValidationPipe` nativo sobre los esquemas de `@focaldrop/shared`** — Se registra `StandardSchemaValidationPipe` (Nest 12) globalmente como `APP_PIPE` en `AppModule` y los controladores declaran `@Body({ schema })` y `@Param('id', { schema })` aprovechando que Zod 4 implementa Standard Schema. Alternativa descartada: mantener un `ZodValidationPipe` propio dentro de cada módulo.
- **D-nueva · Formato `{ code, message }` para excepciones de dominio en NestJS** — Los errores esperados de negocio (como `CLIENT_NOT_FOUND` o `CLIENT_HAS_GALLERIES`) incluyen una clave máquina estable `code` junto con `message`, para que la web distinga casos concretos sin acoplarse al texto en inglés.
- **D-nueva · Servicios de NestJS limpios** — Los archivos `*.service.ts` solo importan lo necesario y exportan la clase `@Injectable()`, moviendo tipos, interfaces, mapeadores y constantes de apoyo a archivos hermanos (el documento de convenciones `CLAUDE.md` se actualiza aparte tras acordar todas las reglas del equipo).

## Historial

- 2026-12-04: **Clientes (H1-02, #119).**
  - **Base de datos:** tabla `clients` en `apps/api/src/db/schema/clients.ts` y migración `apps/api/drizzle/0002_clients.sql` con `UNIQUE (id, agency_id)` para la llave compuesta de `galleries` (H1-08), índice no único `(agency_id, lower(email))` para detectar correos compartidos sin bloquear familias, columna preparada `whatsapp_opt_in_at`, RLS habilitado y permisos de capa 0 para `app_api` (D60).
  - **Contratos compartidos:** esquemas Zod `CreateClientSchema`, `UpdateClientSchema`, `ClientSchema`, `ClientListResponseSchema`, `DeletedClientResponseSchema` y helper reutilizable `normalizeOptionalText` en `@focaldrop/shared`.
  - **API (`apps/api/src/clients/` y `src/common/pg-error.ts`):** módulo `ClientsModule` (`ClientsController`, `ClientsService`, `ClientsRepository` sobre `TenantRepository`, `client.mapper.ts`, `client-record.interface.ts`, `clients.constants.ts`), validación nativa con `StandardSchemaValidationPipe` (`APP_PIPE`) y helper transversal `src/common/pg-error.ts`. `owner` y `staff` crean, listan y editan; solo `owner` borra físicamente (`DELETE /admin/clients/:id` responde `409 CLIENT_HAS_GALLERIES` ante `RESTRICT`, y `404` entre agencias).
  - **Panel web:** ruta `/admin/clients` (`ClientsPanel`, `ClientForm`, `actions.ts`, `client-form.model.ts` y `TextField` con soporte `multiline` sobre React Aria `TextArea`). Las mutaciones corren con Server Actions (`useActionState` + `revalidatePath('/admin/clients')`), manteniendo la lista del servidor como única fuente de verdad, detección no bloqueante de correos repetidos, borrado con `ConfirmDialog` solo para `owner` y textos en `apps/web/src/i18n/es-MX.ts`.

## Tiempo

- H1-02 (Clientes): estimado 5 h; real ≈ 2 h asistidas (incluyendo ajustes de revisión).

## Pendientes

- **Búsqueda y paginación en servidor para `GET /admin/clients`:** el MVP devuelve la lista completa de la agencia y filtra en el navegador; paginar y filtrar en Postgres cuando crezca el volumen por agencia.
- **Reorganizar módulos previos de `apps/api/src/`** al punto medio acordado con el equipo en `#151`.
