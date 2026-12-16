# ci: pull the test postgres from ecr public

PR: #159 · Autor: Rubén

## Historial

- 2026-12-16: **El Postgres de la CI se baja de ECR Public → PR #159.**
  - **Qué pasaba:** el job `test` levanta `postgres:17` como contenedor de servicio. El 2026-12-16 los runners no pudieron bajarlo de Docker Hub en seis intentos seguidos, cuatro del #156 y dos del #158, entre las 13:16 y las 13:33 (hora de Hermosillo). La respuesta fue "authentication required" y luego 429. El job fallaba antes de correr una sola prueba, y como `test` es obligatorio, bloqueaba el #156 y el #158. Las páginas de estado de Docker Hub y de GitHub decían que todo estaba bien.
  - **El arreglo**, solo en `.github/workflows/ci.yml`: la imagen pasa a ser `public.ecr.aws/docker/library/postgres:17`. Es la misma imagen oficial, en el espejo que Amazon mantiene de la biblioteca de Docker Hub, y se baja sin login. Revisé que ese espejo tiene la etiqueta `17`.
  - **Probado:** el job `test` de este mismo PR ya corre con el espejo, porque GitHub usa el workflow del PR.
  - **Después del merge:** el #156 y el #158 necesitan "Update branch", porque un reintento vuelve a usar el workflow viejo.

## Tiempo

- Diagnóstico y arreglo (R): sin estimado; real ≈ 0.5 h asistida.
