---
name: editar-reel
description: Editar reels para Oh Lalá o sus clientes (BASIS y otros) a partir de videos crudos y una idea en una frase. Usar cuando Oriana mande videos, clips o capturas de reels y pida editar, armar, unir o cambiar un reel, un gancho, un título o textos en pantalla.
---

# Editar un reel

Oriana manda los videos y la idea en una frase. **Vos decidís la edición y entregás un MP4.** Ella no elige letra, cortes ni efectos: los corrige después, con palabras ("título más corto", "sacá la caja"). No le pidas un guion ni que complete un formulario.

## Pasos

1. **Mirá todo el material**: una tira de cuadros por video (`ffmpeg … tile=8x1`) y qué sonido tiene. Anotá qué pasa en cada tramo.
2. **Marca**: `ohlala` o el cliente, en `marcas.json`. Para BASIS cargá también la skill `basis-diseno` (voz, datos, checklist; el logo está en su sistema de diseño). Cliente nuevo: sumá su marca al archivo con los datos de su manual.
3. **Elegí un gancho** de la biblioteca según la idea y el material. Uno por reel; el resto acompaña.
4. **Escribí el plan** (`plan.json`) en el scratchpad, nunca en el repositorio, que es público. 15 a 25 s, planos de 1 a 3 s, el gancho legible desde el primer segundo, un solo cierre.
5. Si hay trazos, corré `node reel.cjs plan.json --guia` y leé las posiciones en `guia.png` (cada cuadro de la grilla es 0,1).
6. `node reel.cjs plan.json`, **mirá `revision.png`** y corregí lo que no se lea, tape una cara o quede fuera de zona. Los cambios rehacen solo el clip tocado.
7. `node reel.cjs plan.json --retocar` arma una página con el reel adentro para que Oriana cambie letras, textos, colores y sonidos y lo descargue (Chrome, computadora). Con `--web` sale una carpeta (`index.html`, `letras.js`, `video.mp4`) para crear un artifact privado con `publish_files` y declararle `downloads: true`: Oriana prefiere el enlace al archivo. Compartirlo lo decide ella.
8. Entregá el MP4 con SendUserFile y en el mensaje: qué se ve por segundo, qué hay que confirmar y el texto para publicar.

## Biblioteca de ganchos

| Gancho | Cuándo | Cómo | Visto en |
|---|---|---|---|
| **Lápiz de obra** | Espacios, productos, antes y después, procesos | `tiza` con `congelar`: la imagen se detiene y se dibujan contornos, flechas y notas. Blanco sobre fondos oscuros, tinta sobre claros | arquitectura.ikigai |
| **Palabra gigante** | Casi todo; promesa o número | `gigante`: 2 a 4 renglones y uno enorme | anatejedorrr, sharonq.ugc |
| **Tarjetas que caen** | "De dónde saco…", listas, resumen de un proceso | `tarjetas`: 3 imágenes inclinadas arriba y título gigante abajo | nayaramarey |
| **Pregunta editorial** | Confesión, historia, tono premium | `editorial`: serif con una palabra en cursiva y bajada chica | vanessaescoteoficial |
| **Paso a paso** | Tutoriales e instalación | `paso`: etiqueta, frase y línea de medida | manual de BASIS |
| **Detrás de la persona** | Alguien hablando a cámara | Editor de `docs/editor` (estilo Creadora), que recorta la silueta y pone los subtítulos | solangeeferreira |

Todavía no hechos: recorte tipo collage (_valencita), pantalla dividida y órbita (sterngrowth), recorrido por ambientes con letra manuscrita (natmaquieira), la referencia al lado del propio (geroparrado). Si un reel los pide, sumá el efecto a `efectos.html` y a esta tabla.

**Cuando Oriana mande un reel de referencia:** traducí la *mecánica* (qué frena el dedo, tamaños, ritmo), no copies textos, colores ni imágenes de esa cuenta. Los enlaces de Instagram y Pinterest no abren desde acá: pedí capturas o una grabación de pantalla. Sumá lo nuevo a la tabla.

## Plan

```json
{ "marca": "basis", "salida": "reel.mp4", "musica": { "archivo": "tema.mp3", "volumen": 0.3 },
  "clips": [
    { "video": "a.mov", "inicio": 0, "dur": 3, "zoom": 1.3, "foco": [1, 0.75], "sonido": 0.5,
      "efecto": { "tipo": "gigante", "lineas": ["Así fue instalar", "pisos SPC"], "grande": 1, "y": 0.55, "velo": true } },
    { "video": "b.mov", "dur": 1, "congelar": 1.9, "desde": 1,
      "efecto": { "tipo": "tiza", "color": "#2B2A29", "trazos": [{ "puntos": [[0.2, 0.5], [0.8, 0.6]], "cerrar": false }],
                  "notas": [{ "texto": "La\nesquina", "en": [0.1, 0.7], "flecha": [[0.3, 0.7], [0.4, 0.6], [0.5, 0.5]] }] } },
    { "dur": 2.4, "efecto": { "tipo": "cierre", "logo": "logo.png", "claim": "…", "llamado": "…" } } ] }
```

- Posiciones en fracción del cuadro (0 a 1). `efecto` puede ser una lista. `*palabra*` la acentúa. `desde`: segundo en que entra el efecto.
- `congelar`: segundos que se detiene el último cuadro. `foco`: qué parte queda al hacer `zoom`. `velo`: oscurece detrás del texto.
- `fx`: sonido al aparecer (`aire`, `lapiz`, `golpe`, `pop`, `clic`, `brillo`, `no`); si falta, va el de cada efecto. `volumenEfectos`: 0 a 1. Están hechos por código en `sonidos.js`, sin derechos de terceros.
- `estilo` cambia la marca solo en ese reel: `{ "titulo": "Anton", "peso": 400 }`. Letras disponibles en `efectos.js`.
- `tarjetas` usa imágenes o cuadros de un video: `"b.mov@1.5"`.

## Reglas

- Texto importante entre 250 y 1500 px de alto; Instagram tapa el resto y los 130 px de la derecha abajo.
- Nada de datos, pasos ni resultados que no se vean o no estén confirmados. Los marcás para revisar.
- Por defecto sin sonido original, salvo herramientas o ambiente claro: puede haber charlas que no se escuchan desde acá. Avisalo.
- Cara de una persona que no dio permiso: recortá el encuadre o usá otra toma.
- Clips de películas o series: no, tienen derechos. Usá material propio.
- Nada se publica ni se manda al cliente sin el OK de Oriana.
