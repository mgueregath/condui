# Elegir Navoro en desarrollo

Desde `ssh-gui`, inicia Condui con un checkout local. La ruta puede ser absoluta o relativa a `ssh-gui`. Si omites `NAVORO_DIR`, se usa el submódulo inicializado en `backend/dbexplorer`.

```sh
wails3 task dev:navoro NAVORO_DIR="/ruta/a/navoro"
```

Sin `NAVORO_REF`, se incluyen los cambios sin commit. Para probar una revisión concreta, añade un tag, una rama o un commit disponible en ese repositorio.

```sh
wails3 task dev:navoro NAVORO_DIR="/ruta/a/navoro" NAVORO_REF=v1.2.1
wails3 task dev:navoro NAVORO_DIR="/ruta/a/navoro" NAVORO_REF=origin/main
wails3 task dev:navoro NAVORO_DIR="/ruta/a/navoro" NAVORO_REF=656f63e
```

También puedes definir `NAVORO_DIR` en el entorno de tu terminal y pasar solo `NAVORO_REF` al comando. La tarea resuelve la referencia localmente. Actualiza las referencias Git antes de iniciar si necesitas cambios remotos.

## Qué cambia durante la sesión

- La tarea activa `dbmanager` y crea un `go.work` temporal para Condui y el Navoro elegido. Con una referencia explícita prepara una copia temporal en el commit resuelto. Conserva la rama y los cambios del checkout original. Git copia los objetos con `--no-hardlinks` para que el repositorio y la carpeta temporal puedan estar en volúmenes distintos.
- Compila el frontend de la misma revisión desde `frontend` o `core/frontend`. La primera instalación de dependencias requiere acceso al registro de npm o una caché disponible. Cada copia temporal instala sus propias dependencias.
- Para cambiar de revisión o incorporar cambios del frontend de Navoro, detén la sesión y vuelve a iniciar la tarea. El frontend se incrusta al compilar.
- La tarea mantiene el pin del submódulo, el workspace habitual y la configuración de release. La revisión elegida debe implementar la API de Go que consume `backend/dbmanager`.
