# Oh Lalá · Web

Sitio de Oh Lalá (Lalaverse). El archivo publicado está en `docs/index.html`.

Para verlo en línea: Settings > Pages > Branch `main`, carpeta `/docs`.

Las consultas se guardan en una planilla de Google cuando se completa `leadsUrl` dentro de `CONFIG` en `docs/index.html`.

## Editor de Reels

Está en `docs/editor/`. Arma un reel a partir de tus videos, una idea y un guion, y lo descarga en MP4. Se usa en Chrome, en la computadora. Los videos no se suben a ningún lado.

Para verlo en tu computadora: `python3 -m http.server -d docs` y abrir `http://localhost:8000/editor/`. Pruebas: `node --test tests/editor.test.mjs`.

## Sala de edición

`sala/` es la página donde se suben videos, se escribe la idea y se arma el reel. Vive como artifact privado en claude.ai (usa `db`, `assets`, `sample` y `downloads`). `sh sala/armar.sh CARPETA` junta los archivos; faltan `letras.js` (lo genera `reel.cjs --retocar --web`) y `logo-basis.png` (sistema de diseño de BASIS). Los videos no van al repositorio. Pruebas: `node --test tests/sala.test.cjs`.
