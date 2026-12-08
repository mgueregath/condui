# Protección de conexiones sin SSH durante la sincronización

La sincronización podía borrar una conexión local si su ID faltaba en el conjunto remoto y su contenido coincidía con el de la última sincronización. Un conjunto remoto parcial también podía activar esa regla.

Al combinar los datos remotos, Condui conserva las conexiones locales con SSH deshabilitado cuyo ID falta en el conjunto remoto. Esto cubre VNC, noVNC y RDP, incluidos los registros antiguos que indican el tipo de conexión mediante el protocolo. Las actualizaciones remotas con el mismo ID siguen pasando por la resolución de conflictos existente. Para eliminar una conexión sin SSH de otro equipo, hay que eliminarla también en ese equipo.

El cambio protege registros que todavía existen. Las conexiones borradas antes del cambio requieren una copia anterior o un dispositivo donde aún estén guardadas.
