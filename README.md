# Corrector de exámenes — versión de prueba funcional

## Archivos para GitHub Pages
Sube los cinco archivos a la raíz del repositorio:
- `index.html`
- `styles.css`
- `app.js`
- `respuestas.js`
- `coordenadas.js`

## Qué hace esta versión
- Selecciona modelo 0, A, B o E.
- Carga una imagen PNG/JPG/WEBP de la página completa.
- Busca marcas circulares ROJAS en las posiciones fijas de las opciones de la plantilla.
- Compara las marcas con la clave oficial y calcula correctas, incorrectas y en blanco.
- Si encuentra una marca dudosa, detiene la corrección.

## Limitación importante
Esta versión está calibrada para la plantilla PDF concreta, escaneada/convertida a imagen completa, vertical y sin recortar, y para círculos rojos similares a los del ejemplo digital proporcionado. No está validada todavía para fotos con perspectiva, sombras, otros colores de bolígrafo ni páginas giradas. En esos casos puede detenerse con error de lectura; no debe utilizarse aún para calificar alumnos en producción.

El análisis se realiza en el navegador; la imagen no se envía a un servidor.

## Cambios en la versión 2
El reconocimiento rojo ya no presupone que la imagen ocupa exactamente 511×757: localiza 20 marcas rojas y registra su posición respecto a las dos columnas. Esta versión no admite todavía respuestas en blanco ni tinta negra/azul con garantías; ante esos casos detiene la corrección.


## Ajuste de umbral tras revisar la imagen PNG de demostración
Se redujo el umbral de detección de anillo rojo: el recuento real de píxeles de los círculos de la imagen de muestra estaba por debajo del umbral anterior, por lo que las 20 preguntas aparecían como dudosas. La imagen de demostración se ha comprobado con este nuevo umbral. Sigue siendo una calibración específica para los círculos rojos de la muestra; no implica validación para bolígrafo manuscrito ni fotos de móvil.


## Corrección del detector (29-11-2026)
El detector ya no busca componentes rojos. Puntúa tinta en el anillo exterior de cada opción, excluyendo el texto impreso del centro. Así admite tinta oscura negra y tinta azul/roja sin exigir un color concreto. Las preguntas en blanco se separan de las lecturas ambiguas; si hay alguna ambigua, se detiene toda la corrección.
