# Credenciales de bases de datos en Navoro

La ventana integrada ofrece **Recordar credenciales** con una sesión SSH activa y la bóveda de Condui desbloqueada. El perfil SSH, el motor normalizado y el puerto identifican un único usuario de base de datos. Las sesiones nuevas del mismo perfil recuperan esa preferencia.

Condui resuelve el perfil desde la sesión SSH. Guarda el usuario y la contraseña juntos en un valor cifrado de la tabla local `settings`, mediante `account.EncryptField` y la clave de la bóveda. La ruta de lectura solo devuelve `saved` y el usuario. El campo `useSaved` de la solicitud de conexión permite usar la contraseña en el servidor local sin devolverla a la ventana.

El guardado y el reemplazo se realizan después de autenticar correctamente. Desmarcar la opción elimina las credenciales al conectar con éxito. **Olvidar** las elimina de inmediato, incluso si la contraseña dejó de funcionar. Una conexión fallida conserva el registro anterior.

El archivo anterior `~/.condui/db-creds.json` no identifica el perfil SSH. No se importa ni se modifica. SQLite sigue utilizando SFTP sin credenciales adicionales.

Esta función necesita la interfaz actualizada de Navoro y el controlador actualizado de Condui. En desarrollo, el lanzador `dev:navoro` admite seleccionar la copia local de Navoro con `NAVORO_DIR`.
