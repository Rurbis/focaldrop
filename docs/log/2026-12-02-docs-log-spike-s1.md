# docs(log): record spike S-1 results

Issue: #122 · PR: #148 · Autor: Rubén

## Decisiones

- **D-nueva · Las vistas previas se generan en un solo Web Worker y en serie, decodificando la foto completa** (precisa D52 y B6) — S-1 (H1-05) pasó los umbrales de la Parte A en Edge y Chrome 158 con los 8 JPG de muestra de la agencia (hasta 24 MP), repetidos hasta 300: 300 de 300 sin errores, unos 680 ms por foto (p50; p95 de 810 ms) y WebP sin EXIF. H1-13 sigue ese camino: `createImageBitmap` sobre el archivo completo, que ya aplica la orientación del EXIF; un `OffscreenCanvas` para la vista de 2048 px y otro para la miniatura, escalada desde la vista; cada `ImageBitmap` se cierra al terminar; y si el navegador no codifica WebP (lo dice `blob.type`), se guarda en JPEG. **Por qué:** pasa con margen (el umbral es menos de 2 s por foto y al menos 95 % con vista previa), y la alternativa, leer el encabezado JPEG para redimensionar al decodificar, solo ganó un 8 % a cambio de mantener un lector propio. Con un solo Worker, 1,000 fotos toman unos 11 minutos, en paralelo con la subida, que tarda más.

## Historial

- 2026-11-27: **Spike S-1 (H1-05), en local y sin R2.** Además de las dos variantes, el navegador sacó un cuadro de 1920×1080 del MP4 de muestra en 0.7–0.85 s, así que la miniatura de video de D144 es posible. La vista pesa de 128 a 603 KB: unos 0.3 GB por galería de 1,000 fotos. Resultados completos en el [comentario de la #122](https://github.com/Rurbis/focaldrop/issues/122#issuecomment-7361265789).
- 2026-12-02: **El código del spike queda en la rama `spike/s1-previews`,** que no se mezcla (como la de S-4). La ruta de las muestras pasó a la variable `S1_SAMPLES_DIR`, y las fotos de la agencia nunca salieron de la máquina (D130). Después de ese cambio se volvió a correr con 16 fotos en Edge 158: sin errores y sin EXIF.

## Tiempo

- H1-05 (spike S-1): estimado 4 h; real ≈ 4 h asistidas.

## Pendientes

- **Safari en Mac:** no se probó. H1-13 revisa `blob.type` y usa JPEG si no hay WebP; falta comprobarlo en un Mac.
- **Memoria del proceso:** el heap de JS se queda en 2 MB porque las imágenes viven fuera de él. Se comprobó que 300 fotos seguidas terminan sin errores, pero no se midió la memoria del proceso.
- **Miniatura de 800 px:** los tiempos se midieron con la de 400 px. H1-13 los mide de nuevo con la de 800 (D-nueva del #109).
- **Variante que redimensiona al decodificar:** se retoma solo si S-5 (H1-04) muestra que las vistas previas compiten con la subida.
