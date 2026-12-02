# Spike S-1 · Vistas previas en el navegador (H1-05)

Código del spike S-1 ([#122](https://github.com/Rurbis/focaldrop/issues/122)). **Esta rama no se mezcla**, como la de S-4: queda como referencia de lo medido. Los resultados están en [el comentario de la #122](https://github.com/Rurbis/focaldrop/issues/122#issuecomment-7361265789) y en la nota de bitácora del [PR #148](https://github.com/Rurbis/focaldrop/pull/148).

Genera la vista de 2048 px y la miniatura de 400 px de cada JPG (D52) en un Web Worker con `OffscreenCanvas`, y mide el tiempo por foto, los errores y si queda EXIF con 300 fotos seguidas. Compara dos variantes:

- `full`: decodifica la foto completa y la escala en el canvas. Es la que se queda.
- `resize`: lee el tamaño y la orientación del encabezado JPEG y decodifica directo a 2048 px.

También saca un cuadro del primer MP4.

La miniatura pasó después a 800 px (D-nueva del #109). Para medirla, cambia `SIZES` en `worker.js`.

## Cómo correrlo

Necesita Edge o Chrome instalado y una carpeta local con las muestras: `Fotos/` con los JPG y `Videos/` con al menos un MP4. **Las muestras de la agencia nunca entran al repo** (D130).

```powershell
pnpm install --ignore-workspace
$env:S1_SAMPLES_DIR = "C:\ruta\a\las\muestras"
node run.mjs msedge 300
```

`run.mjs` levanta `server.mjs` en `127.0.0.1:4419`, abre el navegador sin ventana (`msedge` o `chrome`) y escribe en la consola el resumen de las dos variantes y el cuadro del video.

Para verlo en el navegador, corre `node server.mjs` con la misma variable y abre http://127.0.0.1:4419.
