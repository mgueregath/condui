# Tooltips de los botones

Los botones con ayuda muestran su tooltip al pasar el puntero, con una demora programada de 0 ms. También se muestra al llegar al control con Tab y se cierra con Escape. El toque en pantalla no lo activa.

La ventana principal y las vistas integradas, incluidos Docker Explorer y el explorador de bases de datos, tanto integrados como en sus ventanas independientes, usan el mismo comportamiento. Para añadir ayuda a un botón, usa `data-tooltip` con el texto traducido. Si el botón solo muestra un icono, añade un nombre accesible con `aria-label`.

El tooltip se posiciona dentro de la ventana y se cierra al salir del control, al desplazar el contenido o al cambiar de ventana.
