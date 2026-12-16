# feat(api): add the R2 storage module

Issue: #118 · PR: #155 · Autor: Rubén

## Decisiones

- **D-nueva · `aws4fetch` para firmar R2** (precisa D131) — La API firma con `aws4fetch` 1.0.20 (SigV4 con `fetch`, sin dependencias) y no con el SDK de AWS, que pesa decenas de paquetes y alarga el arranque en frío (#107). Es el ejemplo que publica Cloudflare para R2. Solo `apps/api/src/storage` puede importarlo (regla de ESLint con su prueba).
- **D-nueva · Un bucket y un token por entorno** (precisa D49 y D105) — `focaldrop-dev`, `focaldrop-staging` y `focaldrop-production`, en ENAM junto a Cloud Run `us-east4`. Cada uno con su token de cuenta (no de usuario) con Object Read & Write solo en su bucket, para que una llave filtrada alcance un solo entorno. Vencen el 2027-12-02. R2 no tiene emulador local de su API S3, así que el desarrollo usa un bucket real propio; la CI usa un doble en memoria.
- **D-nueva · R2 obligatorio en staging y producción** (precisa D105) — La API no arranca en staging ni en producción sin las cuatro variables de R2, igual que con `SUPABASE_JWKS_URL`. En local arranca sin ellas y cada llamada al almacenamiento falla con un mensaje que dice qué poner. Las cuatro van juntas o ninguna.
- **D-nueva · El secreto de producción sin lector hasta H1-09** (precisa D105) — `api-r2-secret-access-key-production` existe vacío o con su valor, pero ninguna cuenta lo puede leer hasta que exista la cuenta de servicio de producción (#126). Así la API de staging nunca puede escribir en el bucket de producción.
- **D-nueva · `Content-Type` dentro de la firma** — Cada URL de subida firma el tipo de archivo; R2 rechaza con 403 un PUT con otro tipo. Las llaves de objeto las arma solo el servidor y se validan (segmentos ASCII, sin `.` ni `..`, hasta 512 caracteres). Los errores llevan la operación y el estado, nunca URL, llave ni credencial.

## Historial

- 2026-12-02: **módulo `storage` de la API y R2 por entorno (#118):** `ObjectStorage` con `presignPut`, `head` y `delete`, su versión R2 y un doble en memoria para la CI; variables `R2_*` validadas en `config/env.ts`; `pnpm storage:smoke` prueba un bucket de verdad (PUT firmado, tipo ajeno rechazado, `HeadObject` y borrado). `deploy-api.yml` pasa las variables y lee la llave secreta de Secret Manager; `bootstrap.sh` crea los dos secretos de R2 y da acceso solo al de staging. El CORS de los tres buckets queda versionado en `infra/cloudflare/`, la carpeta que ya preveía la metodología.
- 2026-12-09: **R2 creado y probado de punta a punta (#118):** los tres buckets, su CORS y sus tokens quedaron en la cuenta de Cloudflare; los secretos en Secret Manager y GitHub Environments. `pnpm storage:smoke` pasa contra `focaldrop-dev` y `focaldrop-staging`, y los preflights de CORS aceptan y rechazan los orígenes esperados en los tres buckets. La prueba encontró que `fetch` de Node acepta gzip por omisión y Cloudflare comprime las respuestas de texto de 50 bytes o más sin mandar `Content-Length`, también en `HEAD`; `head()` ahora pide `Accept-Encoding: identity`.

## Tiempo

- Estimado 4 h (H1-01).

## Pendientes

- Renovar los tres tokens de R2 antes del 2027-12-02.
- H1-04 (S-5): comprobar si R2 acepta firmas para las operaciones multipart con `POST` (crear y completar); su documentación de URLs firmadas solo menciona GET, HEAD, PUT y DELETE. Si no, Nest hace esas dos llamadas y el navegador sube las partes.
- H1-04 (S-5): ajustar el CORS si Uppy necesita más métodos o encabezados.
- H1-09 (#126): dar a la cuenta de servicio de producción acceso al secreto de producción. `R2_BUCKET` y `R2_ACCESS_KEY_ID` ya están en el Environment `production`.
- Integración semanal (bitácora §4.1, D11, D130): Cloudflare sube R2 Standard de $0.015 a $0.0185 por GB-mes para suscripciones nuevas desde el 2027-01-01; las existentes, como la nuestra, conservan $0.015 hasta el 2027-03-15. Mientras estemos dentro de los 10 GB gratis no cambia nada.
