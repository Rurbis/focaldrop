# fix(deps): patch the cross-spawn and minimatch advisories

PR: #156 · Autor: Rubén

## Historial

- 2026-12-09: **Alertas #58 y #59 de Dependabot → PR #156.**
  - **Qué eran:** dos avisos publicados el 2026-12-04.
    - `cross-spawn` GHSA-w3gc-668g-rf8f (alta): inyección de comandos en Windows. Se salta la detección de archivos `.bat`/`.cmd` que agregó la 7.1.0 cuando el comando lleva comillas, espacios o `PATHEXT` propio.
    - `minimatch` GHSA-3924-r96c-gp9w (baja): una opción `__proto__` envenena la caché compartida de matchers.
  - **Exposición:** ninguna en producción.
    - `cross-spawn` solo lo usa ESLint, y lo que ejecuta no viene de una petición.
    - `minimatch` viene de ESLint, typescript-eslint, `glob` y la CLI de Nest. Sus patrones y opciones salen del repo, y ninguno pasa una opción `__proto__`.
  - **Arreglo:**
    - **Lockfile:** `cross-spawn` 7.1.1, que ESLint acepta con `^7.0.6`.
    - **Override:** `minimatch` 11.0.10, que amplía el que ya había. La CLI de Nest fija la 11.0.5; ESLint, typescript-eslint y `glob` ya aceptan la 11.0.10 y pnpm la reutiliza.
    - **Regla de los 14 días:** `cross-spawn` 7.1.1 y `minimatch` 11.0.10 todavía no los cumplen y entran exentos con su versión exacta (D150).
    - **Revisión de las versiones exentas:**
      - `cross-spawn` 7.1.1 no trae provenance, igual que sus versiones anteriores. Revisé su diff: solo cambia cómo arma el comando para `cmd.exe` y la publica el mismo mantenedor. No agrega dependencias. Su único script nuevo es un `prepare` de husky para su propio repo, que pnpm no corre al instalar desde el registry.
      - `minimatch` 11.0.10 sí trae provenance. Su diff solo cambia la copia de las opciones y comentarios de cobertura.
  - **Limpieza:** se borran las exenciones de `terser@5.51.3`, que cumplió 14 días el 2026-12-04, y de `cross-spawn@7.1.0`, que ya no está en el lockfile.
  - **Verificación:** `pnpm audit` sin avisos, y la revisión de edad pasa con las dos exenciones.

## Tiempo

- Revisión de las alertas y arreglo (R): sin estimado; real ≈ 0.5 h asistida.

## Pendientes

- **Exenciones de edad:** borrar `cross-spawn@7.1.1` de `minimumReleaseAgeExclude` desde el 2026-12-12, y `minimatch@11.0.10` desde el 2026-12-14. La CI lo pide en esas fechas.
- **Override de `minimatch`:** el pendiente del #117 sigue, pero ahora se quita cuando los paquetes acepten la 11.0.10, no la 11.0.8.
