# Corrector de exámenes — selección manual de esquinas

Sube estos seis archivos a la raíz del repositorio GitHub Pages: index.html, styles.css, app.js, respuestas.js, coordenadas.js y README.md.

Uso:
1. Selecciona modelo y fotografía.
2. Toca las cuatro esquinas del papel en orden: superior izquierda, superior derecha, inferior derecha, inferior izquierda.
3. Pulsa «Enderezar y procesar examen».

La aplicación transforma la hoja a la plantilla y compara con la clave seleccionada. No depende de detectar automáticamente los bordes. El procesamiento usa OpenCV.js desde CDN y requiere Internet.

IMPORTANTE: esta es una implementación de calibración manual. La localización de las esquinas queda en manos del usuario; la lectura de círculos/bolígrafo debe validarse con fotografías reales antes de utilizarla para calificar. Si alguna respuesta se detecta como ambigua, no se calcula nota.


## Corrección de carga de OpenCV
OpenCV.js se carga ahora de forma diferida y espera tanto si la biblioteca se presenta como Promise como si el runtime WebAssembly tarda en inicializarse. El botón muestra el estado «Procesando…» y presenta mensajes visibles si faltan las cuatro esquinas o si falla la descarga de la biblioteca.


## Interfaz móvil revisada
Al elegir una imagen, el panel de selección de esquinas se muestra y la página se desplaza hasta él. La imagen se dibuja en un canvas táctil; se marcan las esquinas con toques/pointer events y aparecen números 1-4. El botón de procesamiento solo se activa cuando hay cuatro puntos.


## Corrección de bloqueo al procesar
El arranque de OpenCV se gestiona ahora con una única promesa, un límite de 45 segundos y detección de su inicialización WebAssembly. Se evitan listeners Promise repetidos y se muestran fases separadas: carga del motor, enderezado y lectura. Si no arranca, se muestra un error en lugar de dejar el botón indefinidamente en «Procesando».


## Barra de progreso y rendimiento
La interfaz muestra una fase de carga animada mientras OpenCV inicia, luego fases de enderezado y lectura con avance por pregunta. Las fotografías grandes se reducen a un máximo de 1800 px antes de procesarse para disminuir consumo de memoria en móviles.
