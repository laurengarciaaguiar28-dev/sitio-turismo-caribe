# Progreso: sitio "Descubre el Caribe"

## Que es

Pagina sencilla con un video promocional de lugares turisticos del Caribe, una foto de fondo y un texto de entrada. Se publica con GitHub Pages desde la rama `main` (carpeta raiz).

## Estado

- Pagina, estilos, foto de fondo, poster y video listos.
- El video publicado es una version liviana (`assets/video/promo.mp4`, 640x346, 1 MB). Se puede reemplazar por una de mayor calidad subiendo un archivo con el mismo nombre en esa carpeta.
- El marco del video usa la proporcion 1080 / 582 (ver `style.css`). Si se cambia el video por otro con otra proporcion, ajustar ese valor.

## Pendiente

- Escribir el texto final de entrada (el actual en `index.html` es provisional).
- Subir una version del video de mejor calidad.

## Como verlo en el propio equipo

Con Node.js instalado: `node server.js` y abrir `http://localhost:3000`.