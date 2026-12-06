# feat(web): add panel sections and mobile navigation sheet

Issue: #120 · Autor: Fabian

## Historial

- 2026-12-04: **Navegación del panel en escritorio y celular (H1-03, #120).**
  - **Apilado sobre #149 (`feat/clients`):** la ruta `/admin/clients` ya existe en #149, y se agrega una vista provisional para `/admin/galleries` (hasta H1-08, #125) para mantener `typedRoutes: true` estricto sin enlaces rotos (`404`).
  - **Secciones en `panelSections` (`apps/web/src/features/panel/nav.ts`):** se agregan `Galerías` (`/admin/galleries`) y `Clientes` (`/admin/clients`) junto a `Inicio` (`/admin`).
  - **Hoja móvil de Mesa de luz (`MobileNavSheet`):** menú desplegable accesible sobre `react-aria-components` (`DialogTrigger`, `ModalOverlay`, `Modal`, `Dialog`) con foco inicial en cerrar, cierre por Escape/backdrop/navegación, `aria-current="page"`, nombre de la agencia y botón «Salir» a ancho completo. En escritorio (`sm:`+) se mantiene la barra horizontal en `PanelNav`.
  - **Muestrario y pruebas:** `MobileNavSheet` entra al muestrario `/admin/ui` (claro y oscuro) con pruebas de accesibilidad `axe` (WCAG 2.2 AA, contraste y tamaño táctil) y capturas de referencia en Linux (`panel-mobile-menu-mobile-light.png` y `panel-mobile-menu-mobile-dark.png`).

## Tiempo

- H1-03 (Navegación del panel en celular): estimado 2 h; real ≈ 1 h asistida.

## Pendientes

- Quitar el placeholder provisional de `/admin/galleries` en H1-08 (#125) y asegurar que no llegue así a producción si H1-09 sale antes.

