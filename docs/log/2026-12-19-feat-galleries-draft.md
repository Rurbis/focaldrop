# feat(galleries): add gallery drafts and panel list across db, api and web

Issue: #125 · Autor: Fabian

## Decisiones

- **D-nueva · Fecha del evento y destinatarios opcionales al crear el borrador** (precisa H1-08) — Solo `clientId` y `title` son obligatorios al crear o editar un borrador (`event_date` nullable y cero o más `gallery_recipients`); ambos se completan antes de publicar (H1-14). Permite abrir un borrador rápido para empezar a subir archivos sin frenar al fotógrafo cuando aún no tiene los correos finales.
- **D-nueva · `cover_file_id` preparado sin clave foránea hasta H1-11** (precisa D89) — La columna `galleries.cover_file_id` nace en `0003_galleries.sql` como `uuid` nullable y su FK `ON DELETE SET NULL` hacia `gallery_files(id)` se agrega en H1-11 (#128) junto con esa tabla, evitando tablas vacías antes de usarlas.
- **D-nueva · `TenantRepository.transactionForTenant` para lecturas y escrituras multi-tabla** (precisa D59) — Extiende `TenantRepository` con un helper transaccional que fija `agencyId` desde el contexto antes de abrir la transacción en Drizzle, manteniendo encapsulada la conexión base y garantizando consistencia atómica entre `galleries` y `gallery_recipients`.

## Historial

- 2026-12-19: **Galerías en borrador y lista del panel (H1-08, #125).**
  - **Base de datos:** esquema `apps/api/src/db/schema/galleries.ts` y migración `apps/api/drizzle/0003_galleries.sql` para `galleries` y `gallery_recipients`, con FK compuesta `(client_id, agency_id) -> clients(id, agency_id) ON DELETE RESTRICT`, FK compuesta `(gallery_id, agency_id) -> galleries(id, agency_id) ON DELETE CASCADE`, índice único `(gallery_id, lower(email))`, restricciones `CHECK` de estados y contadores, índices por estado y vencimiento, RLS habilitado y permisos de capa 0 para `app_api` (D60).
  - **Contratos compartidos (`@focaldrop/shared`):** esquemas Zod `GALLERY_STATUSES`, `GalleryStatusSchema`, `GallerySchema`, `CreateGallerySchema`, `UpdateGallerySchema`, `GalleryListQuerySchema` y `GalleryListResponseSchema` en `packages/shared/src/galleries.ts`.
  - **API (`apps/api/src/galleries/`):** módulo `GalleriesModule` (`GalleriesController`, `GalleriesService`, `GalleriesRepository` sobre `TenantRepository`, `gallery.mapper.ts`, `gallery-record.interface.ts`, `galleries.constants.ts`). `owner` y `staff` listan (con filtro opcional `?status=`), consultan, crean y editan borradores (`409 GALLERY_NOT_DRAFT` fuera de `draft`, `404 CLIENT_NOT_FOUND` con cliente ajeno e idéntico `404` entre agencias); solo `owner` envía a papelera (`POST /admin/galleries/:id/trash` con transición atómica `UPDATE … WHERE status = 'draft' RETURNING` hacia `pending_deletion` y `purge_after` a 7 días, D48).
  - **Panel web (`/admin/galleries`):** reemplaza el placeholder provisional de `#120` con `GalleriesPanel`, `GalleryForm`, `actions.ts`, `server.ts`, `gallery-form.model.ts` y textos en `es-MX.ts`: filtros por estado con conteos, búsqueda, tabla responsiva en escritorio y tarjetas en celular, editor de destinatarios con sugerencia rápida del correo del cliente, aviso con enlace a Clientes cuando no hay clientes y diálogo de confirmación para papelera solo para `owner`.
  - **Pruebas:** unitarias en `shared` y `web`, servicio y e2e HTTP en `api`, e integración con Postgres real (`database.integration-spec.ts`, `galleries.integration-spec.ts` y actualización del `TRUNCATE` en `seed.integration-spec.ts`).

## Tiempo

- H1-08 (Galería en borrador y lista del panel): estimado 8 h; real ≈ 3 h asistidas.

## Pendientes

- **Clave foránea de portada:** enlazar `galleries.cover_file_id -> gallery_files(id) ON DELETE SET NULL` en H1-11 (#128).
- **Ciclo de vida completo y acciones restantes:** publicar (H1-14), transiciones automáticas y cron `lifecycle` (H1-23), extender/restaurar (H1-25) y purga de R2 + filas (H1-26).
- **Paginación y búsqueda en servidor para `GET /admin/galleries`:** como en Clientes, el MVP filtra en el navegador; paginar en Postgres cuando crezca el volumen por agencia.
