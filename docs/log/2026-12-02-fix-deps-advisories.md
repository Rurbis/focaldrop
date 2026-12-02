# fix(deps): patch six advisories in dev and build tools

PR: #117 · Autor: Rubén

## Historial

- 2026-12-02: **Alertas #51 y #53 a #57 de Dependabot → PR #117.**
  - **Qué eran:** seis avisos publicados el 2026-12-01 en `cross-spawn`, `ws`, `minimatch`, `glob` y `terser`.
  - **Exposición:** ninguna en producción. Los seis paquetes vienen de herramientas de desarrollo o de build (ESLint, la CLI de Nest, miniflare, OpenNext, Sentry y Vitest), y sus datos salen del repo, no de una petición.
  - **Arreglo:**
    - **Overrides:**
      - `glob` 14.0.6 y `minimatch` 11.0.9, que amplían los que ya había;
      - `ws` 8.23.0 en miniflare, que fija la 8.21.0;
      - `terser` 5.51.3 en el minificador de OpenNext, que fija la 5.46.0.
    - **Lockfile:** `cross-spawn` 7.1.0, que ESLint acepta con `^7.0.6`.
    - **Regla de los 14 días:** `cross-spawn` 7.1.0 y `terser` 5.51.3 todavía no los cumplen y entran exentos con su versión exacta, como permite D150 para parches y versiones compatibles.
    - **`cross-spawn` 7.1.0 no trae provenance,** igual que sus versiones anteriores. Revisé su diff antes de exentarla: solo cambia el escapado para `cmd.exe`, no agrega dependencias ni scripts, y la publica el mismo mantenedor.
  - **Limpieza:**
    - Se quitan los overrides de `sharp` y `undici` en miniflare y el de `multer` en Nest: desde el #114, esos paquetes ya piden las versiones corregidas.
    - Se quita también el pin de `@isaacs/nonrecursive-glob-match` 1.0.3: la 1.1.0 ya tiene más de 14 días y es la que pide `minimatch` 11.0.8 o más nuevo.
  - **Verificación:** `pnpm audit` sin avisos, y la revisión de edad pasa con las dos exenciones.

## Tiempo

- Revisión de las alertas y arreglo (R): sin estimado; real ≈ 1 h asistida.

## Pendientes

- **Exenciones de edad:** borrar `terser@5.51.3` de `minimumReleaseAgeExclude` desde el 2026-12-04, y `cross-spawn@7.1.0` desde el 2026-12-12. La CI lo pide en esas fechas.
- **Overrides:** quitar los de `ws` y `terser` cuando miniflare y `@node-minify/terser` traigan las versiones corregidas, y los de `glob` y `minimatch` cuando las acepten OpenNext, ESLint, la CLI de Nest y Sentry.
