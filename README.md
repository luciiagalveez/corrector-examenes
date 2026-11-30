# Corrector de exámenes — versión experimental con perspectiva

Archivos para GitHub Pages:
- index.html
- styles.css
- app.js
- respuestas.js
- coordenadas.js
- README.md

Esta versión:
- Permite seleccionar cámara o galería.
- Carga OpenCV.js desde docs.opencv.org.
- Intenta localizar la hoja y corregir perspectiva a la geometría de la plantilla PDF.
- Busca trazos oscuros alrededor de A/B/E, sin exigir un color específico.
- Compara con las claves 0/A/B/E.

IMPORTANTE:
Es una versión experimental. Se ha implementado el flujo de perspectiva y detección por tinta, pero no se debe considerar validada para calificar alumnos hasta probar cada una de las fotografías reales y ajustar umbrales/posiciones. Si no encuentra la hoja o una marca es ambigua, debe detener la corrección. Requiere conexión a Internet para cargar OpenCV.js.
