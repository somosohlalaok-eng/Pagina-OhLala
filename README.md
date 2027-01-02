# Oh Lalá · Web

Sitio de Oh Lalá (Lalaverse). El archivo publicado está en `docs/index.html`.

Para verlo en línea: Settings > Pages > Branch `main`, carpeta `/docs`.

Las consultas se guardan en una planilla de Google cuando se completa `leadsUrl` dentro de `CONFIG` en `docs/index.html`.

## Editor de Reels

Está en `docs/editor/`. Arma un reel a partir de tus videos, una idea y un guion, y lo descarga en MP4. Se usa en Chrome, en la computadora. Los videos no se suben a ningún lado.

Para verlo en tu computadora: `python3 -m http.server -d docs` y abrir `http://localhost:8000/editor/`. Pruebas: `node --test tests/editor.test.mjs`.
