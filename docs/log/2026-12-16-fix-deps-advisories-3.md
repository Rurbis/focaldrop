# fix(deps): patch the vite and semver advisories

PR: #158 · Autor: Rubén

## Historial

- 2026-12-16: **Avisos de `vite` y `semver` → PR #158.**
  - **Qué eran:** dos avisos que `pnpm audit` mostró el 2026-12-16, antes de que Dependabot abriera alertas.
    - `vite` GHSA-p4f5-76q4-ffq7 (crítica): ejecución remota de código en el servidor de desarrollo de Vite, solo si se expone a la red con `--host` o `server.host`.
    - `semver` GHSA-rfgr-cjwv-66j6 (moderada): un rango de versiones muy largo y armado a propósito bloquea el proceso al parsearlo (ReDoS).
  - **Exposición:** ninguna.
    - `vite` solo llega por Vitest, que lo usa dentro del proceso de pruebas sin levantar un servidor. Ningún `vitest.config` ni script usa `--host` o `server.host`, el front corre con `next dev` y las pruebas visuales con Playwright contra Next.
    - `semver` 6 llega por `@babel/core`, que trae `eslint-plugin-react-hooks`. Solo parsea los rangos de los paquetes instalados, no texto de una petición.
  - **Arreglo:** solo el lockfile, sin overrides que mantener.
    - `vite` 8.3.4 → 8.3.7, la versión parchada exacta. Vitest, `@vitest/mocker` y Sentry aceptan cualquier 8.x.
    - `semver` 6.3.1 → 6.3.2. `@babel/core` pide `^6.3.1`.
    - **Cómo se movieron:** `vite` llega como peer de Vitest, y `pnpm update` no lo mueve. `pnpm update semver` sí funciona, pero también sube el `postcss` de Vite. Para que el diff quede en estos dos paquetes, puse un override temporal con la versión exacta, corrí `pnpm install`, lo quité y volví a instalar. pnpm conserva la versión del lockfile porque cumple los rangos.
    - **Regla de los 14 días:** las dos versiones ya la cumplen (`vite` 8.3.7 salió el 2026-11-09 y `semver` 6.3.2 el 2026-11-02), así que no hay exenciones.
    - **Revisión:** las dos traen provenance de GitHub Actions. El diff de `semver` solo reescribe el parser de rangos. `vite` 8.3.7 solo sube los mínimos de `postcss` y `rolldown`, y las versiones que ya tenía el lockfile los cumplen.
  - **Verificación:** `pnpm audit` ya no reporta estos dos avisos; los de `cross-spawn` y `minimatch` que quedan los arregla el #156.

## Tiempo

- Revisión de los avisos y arreglo (R): sin estimado; real ≈ 0.5 h asistida.
