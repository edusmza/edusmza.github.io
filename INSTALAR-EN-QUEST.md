# Instalar Campo VR en los Quest 2

La app instalada abre la web publicada en tu GitHub y la guarda en los lentes. Por eso primero se publica y después se instala. En internet queda solo el programa: los datos de la persona no salen de los lentes.

## 1. Publicar

1. En GitHub, creá un repositorio **público** llamado exactamente `edusmza.github.io`. El nombre importa: la app busca esa dirección.
2. En **Settings > Secrets and variables > Actions**, creá dos secretos con los valores de `clave-firma.txt`: `CLAVE_BASE64` y `CLAVE_PASS`. Ese archivo **no se sube** al repositorio.
3. Subí a la rama `main` todo el contenido de la carpeta `campo-vr`, incluidas las carpetas que empiezan con punto (`.github` y `.well-known`) y el archivo `.nojekyll`.
4. En **Settings > Pages**, elegí *Deploy from a branch*, rama `main`, carpeta `/ (root)`.
5. A los pocos minutos tiene que abrir `https://edusmza.github.io` y también `https://edusmza.github.io/.well-known/assetlinks.json`. Si la segunda no abre, la app instalada no va a arrancar.

## 2. Probar en el navegador de los lentes

Antes de instalar, abrí `https://edusmza.github.io` en el navegador de los Quest y tocá **Entrar en VR**.

En **Ajustes** del menú, activá **Medidor**: muestra los cuadros por segundo y el porcentaje perdido. Hacé La góndola y Seguir la esfera unos minutos.

- **Menos de 1 % perdido:** excelente. Una app nativa no se vería mejor.
- **Entre 1 y 3 %:** aceptable.
- **Más de 3 %:** la app baja sola la nitidez para la próxima sesión. Si sigue igual con nitidez baja, ahí conviene pensar en una versión nativa.

Estos cortes son criterio de este proyecto, no valores publicados por Meta.

## 3. Armar el instalador

1. En la pestaña **Actions**, abrí *Instalador para Quest* y tocá **Run workflow**. Si ya corrió solo y terminó en verde, no hace falta.
2. En **Releases** aparece `campo-vr.apk`. Descargalo a la PC.

## 4. Instalar

1. Creá una cuenta de desarrollador de Meta con la misma cuenta de los lentes, creá un equipo y verificá la cuenta: <https://developers.meta.com/horizon/documentation/android-apps/enable-developer-mode>
2. En la app Meta Horizon del celular, activá **Modo desarrollador** para esos lentes y reinicialos.
3. En la PC, instalá Meta VR Developer Hub (antes Meta Quest Developer Hub) y conectá los lentes con un cable USB de datos. Aceptá el permiso que aparece dentro de los lentes.
4. En el administrador de dispositivos del programa, instalá `campo-vr.apk`.
5. En los lentes, abrí la biblioteca y buscá **Campo VR** en *Orígenes desconocidos* (Unknown Sources).

La primera vez tiene que haber wifi. Después funciona sin conexión.

## Actualizar

Al subir una versión nueva a `main`, los lentes la bajan solos cuando tienen wifi y la usan la próxima vez que se abre la app. No hay que reinstalar, salvo que cambie la carpeta `android/`.

## Datos

- Los datos quedan en los lentes. **Desinstalar la app, borrar los datos del navegador o restablecer los lentes puede borrarlos.**
- Para el respaldo: **Salir** en el menú, **Historial**, **Descargar respaldo**. El archivo queda en Descargas de los lentes y se copia a la PC por USB. En la PC se recupera desde **Ajustes**.
- Las mediciones con los lentes solos no se mezclan con las hechas por Air Link, porque la imagen llega distinta. Hay que repetir la evaluación inicial.

## Si algo falla

| Qué pasa | Qué revisar |
|---|---|
| La app se abre y se cierra, o no entra en VR | Que abra la dirección de `assetlinks.json` y que hubiera wifi la primera vez |
| Actions dice que faltan secretos | El paso 1.2. Después, *Run workflow* otra vez |
| Dice que la clave no coincide | Los secretos tienen que ser los de `clave-firma.txt`, completos |
| No deja instalar una actualización | Tiene que estar firmada con la misma clave. Guardá `clave-firma.txt` |

## Usar otra dirección o cuenta

Cambiá `host` y `paquete` en `app.config.json` y corré `npm install && npm run build && npm i --no-save @meta-quest/bubblewrap-core@1.24.1 && node scripts/android.mjs`.
