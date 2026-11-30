# Corrector de exámenes — procesamiento nativo sin OpenCV

Sube todos estos archivos a la raíz del repositorio GitHub Pages:
- index.html
- styles.css
- app.js
- respuestas.js
- coordenadas.js
- README.md

Esta versión elimina la dependencia de OpenCV.js/WebAssembly que se quedaba atascada durante la carga.
El navegador realiza la corrección de perspectiva mediante una homografía calculada en JavaScript y Canvas, y analiza las marcas en la imagen rectificada.

Pasos: seleccionar modelo, subir foto, tocar las cuatro esquinas en orden (superior izquierda, superior derecha, inferior derecha, inferior izquierda), y pulsar «Enderezar y procesar examen».

La barra avanza por fases y pregunta. El reconocimiento de marcas sigue siendo experimental y debe validarse con fotografías reales antes de usarlo para calificar.
