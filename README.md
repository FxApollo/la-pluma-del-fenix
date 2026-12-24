# La Pluma del Fénix

Relatos con música e ilustraciones que transforman la atmósfera mientras avanzas.

**Leer:** https://fxapollo.github.io/la-pluma-del-fenix/

Cada relato tiene su propio enlace, por ejemplo `https://fxapollo.github.io/la-pluma-del-fenix/#plata`.

## Estructura

| Archivo o carpeta | Qué contiene |
| --- | --- |
| `relatos/indice.json` | El orden de los relatos en la biblioteca y la música del menú |
| `relatos/*.md` | Un archivo por relato: textos, imágenes, música y colores de cada escena |
| `musica/` | Música original de la biblioteca |
| `herramientas/componer-musica.mjs` | El programa que compone esa música |
| `index.html`, `style.css`, `app.js` | La página y su funcionamiento |
| `compartir.jpg` | La imagen que aparece al compartir el enlace |
| `404.html` | La página que se muestra cuando un enlace no existe |
| `estadisticas.html` | Tus cifras de lectura (no aparece en el menú) |
| `contador/` | El contador de lecturas, que corre en Cloudflare |

## Cómo añadir un relato

1. Crea `relatos/mi-relato.md`. El nombre del archivo es también su enlace: `#mi-relato`. Usa minúsculas, números y guiones.
2. Añade `"mi-relato"` a la lista `relatos` de `relatos/indice.json`, en la posición donde quieras que aparezca.

Formato del archivo:

```
titulo: Mi relato
etiqueta: Cuento
sinopsis: Una frase que invite a leerlo.
color: #94a3b8

## I. Primera escena
imagen: mi-imagen.jpg
imagen-posicion: inicio
imagen-descripcion: Qué se ve en la ilustración
musica: musica/mi-pista.m4a
musica-nombre: Nombre que se muestra arriba
fondo: #0b101b
acento: #94a3b8

Primer párrafo. Un salto de línea simple sigue en el mismo párrafo.

Una línea en blanco empieza un párrafo nuevo. Usa *asteriscos* para la cursiva.

## II. Segunda escena
...
```

- Cada `## ` empieza una escena.
- Los ajustes van justo debajo del título de la escena, uno por línea, antes del primer párrafo. Todos son opcionales:
  - `imagen-posicion: inicio` pone la imagen antes del texto; si no se indica, va al final.
  - Sin `musica`, la música se apaga suavemente en esa escena.
  - `fondo` y `acento` son los colores de la escena.
- Las imágenes se ven mejor a unos 1080 px de ancho; así también pesan poco.

## Probar en tu computadora

Los relatos se cargan desde archivos, así que la página necesita un servidor local; abrir `index.html` con doble clic no basta:

```
python3 -m http.server
```

Luego abre http://localhost:8000

## Música

La música que suena en la biblioteca mientras eliges un relato es original y la compone `herramientas/componer-musica.mjs` a partir de código, sin muestras ni grabaciones. Es un bucle sin cortes.

Para cambiarla, edita la sección «Las piezas» de ese archivo y genérala de nuevo (necesita macOS por el codificador de audio):

```
node herramientas/componer-musica.mjs
```

## Contador de lecturas

Las cifras se ven en tu enlace secreto, `https://fxapollo.github.io/la-pluma-del-fenix/estadisticas.html#llave=…`

- Cuenta cuántas veces se abre cada relato y cuántas veces alguien llega al final.
- De cada apertura guarda también el tipo de dispositivo (celular, tablet o computadora), el sistema, el país y de dónde llegó (WhatsApp, Google, Instagram…), siempre como totales.
- Las cifras son privadas: se ven solo en los navegadores donde abriste tu enlace secreto (`estadisticas.html#llave=…`). En esos navegadores aparece el botón «Estadísticas» en el menú y tus visitas no se cuentan.
- Cada navegador cuenta como mucho una vez al día por relato. Las visitas desde tu computadora con el servidor local no cuentan.
- Para cambiar la llave: `cd contador && npx wrangler secret put LLAVE_CIFRAS`. El enlace anterior deja de funcionar.
- No usa cookies ni guarda nada sobre los lectores: solo totales por día.
- El servidor es un Cloudflare Worker con una base de datos D1 (`contador/`). Para publicar cambios:

```
cd contador
npx wrangler deploy
```

## Créditos

- Relatos: fxapollo.
- Música de la biblioteca: original, compuesta para este sitio.
- *Blood Red Sun*, de Orange Warnings (`audio/`, en *Plata*), y *Fake Plastic Trees*, de Radiohead (enlazada en *Flores de Plástico*), pertenecen a sus autores.
