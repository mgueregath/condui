# Docker Explorer en React

## Integracion
- Una sola app React y el mismo compilado de Condui.
- Wails abre /#/docker-explorer?session=<id> en una ventana independiente.
- main.jsx selecciona DockerExplorer sin montar App ni sus efectos.
- Componentes separados para stacks, imagenes y confirmacion.
- Llamadas al servicio Go mediante bindings Wails por nombre.
- Se retiran la pagina plana y sus endpoints HTTP. Logs y explorador de bases de datos conservan su servidor.
- Estilos de Layout.css compartidos; reglas propias limitadas al explorador.
- Traducciones ES/EN mediante i18next.

## Validacion manual
1. Compilar manualmente y abrir desde Stacks e Imagenes.
2. Comprobar que la ventana principal conserva terminales y conexion SSH.
3. Verificar acciones Compose, estados y puertos publicados.
4. Probar filtros, seleccion parcial, seleccionar todo y deseleccionar todo.
5. Cancelar y confirmar eliminaciones; comprobar imagenes usadas por contenedores detenidos.
6. Probar desconexion SSH, cambios de idioma, recarga y listas vacias.

No se ejecutaron pruebas dinamicas ni builds.

## Edición de archivos Compose

- En Stacks, el botón **Editar archivos Compose** abre el editor de ficheros remotos. Si Docker informa varias rutas, se elige el archivo antes de abrirlo.
- **Guardar** o Ctrl/Cmd+S escribe el archivo en su ubicación original. El editor admite archivos vacíos y pide confirmación antes de descartar cambios.
- Los archivos del host se guardan por SFTP. Para los archivos leídos desde un Portainer Server local, se guarda en el contenedor identificado al abrir el archivo, conservando los permisos y el propietario del archivo. Si solo se detecta el agente y el archivo no está accesible en el host, el explorador indica dónde buscarlo.
- Guardar modifica el archivo en disco. Para aplicar su configuración se requiere un despliegue posterior.

## Acciones y tooltips de Stacks

- Los controles muestran `docker compose start`, `docker compose stop` y `docker compose restart`. Cada acción ejecuta una sola invocación para el proyecto completo. Usa el nombre y directorio del proyecto, los archivos Compose en el orden que indican las etiquetas de Docker y cualquier archivo de entorno explícito que indiquen esas etiquetas. Se habilitan todos los perfiles y se omiten los argumentos de servicio.
- Para un Portainer Server local, el explorador también puede resolver las rutas de `/data/compose` en el montaje del host. Si la configuración o la CLI de Compose quedan inaccesibles desde el host conectado, la acción devuelve un error.
- **Reiniciar** también está disponible cuando todos los servicios están detenidos, según la semántica de `docker compose restart`.
- **Actualizar** muestra las consultas de contenedores `docker container ls -aq` y `docker container inspect <id>...`. La misma actualización también consulta imágenes, volúmenes y redes.
- Swarm no ofrece `docker stack start`, `stop` ni `restart`. `docker stack deploy` crea o actualiza despliegues y `docker stack rm` elimina los recursos del stack. El panel de Swarm conserva la consulta de contenedores locales.

## Despliegue de proyectos Compose

Los tres botones de despliegue están en la misma hilera que las demás acciones, con un separador vertical y el mismo estilo de botones de icono. Pull usa el color de acento, Up usa el verde de Iniciar y Down usa el rojo de Detener. Ejecutan `docker compose pull`, `docker compose up -d` o `docker compose down` sobre el proyecto completo. `pull` y `up -d` respetan los perfiles que Compose recibe del entorno y de los archivos del proyecto.

`down` pide confirmación y abarca todos los perfiles. Quita los contenedores y las redes administradas por Compose, sin pasar `--volumes`. Los volúmenes anónimos se conservan, aunque Compose no los vuelve a adjuntar automáticamente en el siguiente `up`.

Antes de ejecutar `down`, Condui guarda el nombre, el directorio y las rutas de los archivos Compose y de entorno en su base de datos local, asociados a la conexión y al motor Docker. Si el stack queda sin contenedores, aparece como **Sin desplegar** y sigue ofreciendo `pull` y `up -d` incluso después de reconectar. Se requieren los archivos originales en el host. La edición desde Stacks vuelve a estar disponible cuando Docker vuelve a informar los contenedores.

## Confirmación de acciones de Docker

- En **Stacks**, iniciar, detener, reiniciar, descargar imágenes, desplegar y desmontar requieren confirmación. El diálogo identifica el comando Compose y el stack.
- En el **panel Docker**, iniciar, detener o reiniciar un contenedor requiere confirmación. El diálogo identifica el comando y el contenedor, y se invalida al cambiar de sesión SSH.
- Las consultas de estado, la apertura de registros y la navegación se ejecutan directamente.
