# Editor de Reels · diseño

Aprobado por Oriana el 2/1/2027.

**Para qué:** Oriana tarda mucho editando y se traba al elegir letra, subtítulos y armado. La web propone la edición; ella elige y retoca.

**Recorrido:** subir uno o varios videos (pueden venir ya cortados) y, si hay, el guion → ver 3 versiones editadas (Creadora, Limpia, Placas) → corregir subtítulos como texto → retocar → descargar MP4 1080 × 1920 sin marca de agua.

**Estilo de referencia:** título de 3 líneas con letra apretada, detrás de la cabeza; subtítulos de una palabra que se mueven alrededor de la cara; cambios de encuadre; placas de papel cuadriculado. En colores de Oh Lalá.

**Límites:** los videos no salen de la computadora. Sin abono ni servidor. Chrome de escritorio.

**No incluye:** celular, efectos avanzados, publicar en Instagram, biblioteca de música.

**Alternativas descartadas:** servicio externo de edición (abono y subir videos a terceros) y programa instalable (más difícil de mantener y actualizar).

**Partes** (`docs/editor/`, sin paso de compilación)
- `core.js`: reglas sin pantalla (silencios, frases, guion, estilos). Con pruebas en `tests/editor.test.mjs`.
- `render.js`: dibuja un cuadro. Lo usan la vista previa y la descarga, así lo que se ve es lo que se baja.
- `media.js`: leer videos, audio, silueta de la persona y exportar.
- `worker.js`: pasa la voz a texto dentro del navegador.
- `app.js`: pantallas, línea de tiempo y guardado.

Las palabras y placas guardan el tiempo del video original: al cortar o reordenar clips siguen en su lugar.

**Ajuste del 2/1:** a pedido de Oriana se entra por video + idea + guion, y el editor abre en una vista simple (estilo, título, cierre, letra, color y subtítulos). El resto queda en "Más ajustes".
