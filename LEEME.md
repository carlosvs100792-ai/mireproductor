# MiReproductor

Reproductor de música local para iPhone. Es una app web instalable (PWA): se añade a la pantalla
de inicio desde Safari, funciona sin Internet y no caduca. No usa IPA, Xcode, certificados ni cuenta
de Apple. No tiene anuncios ni telemetría, y tu música nunca sale de tus dispositivos.

Requiere iOS 16.4 o posterior.

1. [Publicarla gratis](#1-publicarla-gratis-una-sola-vez)
2. [Instalarla en el iPhone](#2-instalarla-en-el-iphone)
3. [Pasar música desde Windows](#3-pasar-música-desde-windows)
4. [Manual breve](#4-manual-breve)
5. [Qué no permite Safari y qué se hace en su lugar](#5-qué-no-permite-safari-y-qué-se-hace-en-su-lugar)
6. [Qué está comprobado y qué no](#6-qué-está-comprobado-y-qué-no)
7. [Modificar la app desde Windows](#7-modificar-la-app-desde-windows)

## 1. Publicarla gratis (una sola vez)

La app necesita una dirección `https`. GitHub Pages la da gratis con repositorios públicos.
Se publica solo el programa: **no subas tu música**.

1. Crea una cuenta en https://github.com y un repositorio **público** llamado `MiReproductor`.
2. Pulsa **Add file > Upload files**. Arrastra **el contenido** de esta carpeta: `index.html` debe
   quedar en la raíz del repositorio, no dentro de otra carpeta. Pulsa **Commit changes**.
3. Entra en **Settings > Pages**. En **Source** elige **Deploy from a branch**; en **Branch**, `main` y `/ (root)`. Pulsa **Save**.
4. Espera uno o dos minutos y recarga. Arriba aparece la dirección:
   `https://TU-USUARIO.github.io/MiReproductor/`

**No cambies después el nombre del repositorio ni de usuario.** La música queda asociada a esa
dirección: con otra distinta, la app empezaría vacía.

## 2. Instalarla en el iPhone

1. Abre la dirección en **Safari**.
2. Toca **Compartir** (si no lo ves, está en el menú de tres puntos) y elige
   **Añadir a pantalla de inicio** o **Agregar a Inicio**.
3. Si aparece **Abrir como app web**, déjalo activado. Confirma.
4. Abre **MiReproductor** desde su icono, la primera vez con Internet. En **Añadir > Estado**,
   "Uso sin conexión" debe decir **Listo**. Desde entonces funciona en modo avión.

Importa la música siempre desde el icono. Lo que guardes en una pestaña de Safari no pasa a la app.

## 3. Pasar música desde Windows

### Por Wi-Fi, sin Internet

1. En el PC, abre `pc\Enviar musica.bat` y elige tu carpeta. También puedes arrastrarla encima del archivo.
   - Si Windows muestra "Windows protegió su PC", pulsa **Más información > Ejecutar de todas formas**.
   - Si pregunta por el cortafuegos, permite el acceso en **redes privadas**.
2. Con el iPhone en la misma red, escanea el código que aparece en el PC. Se abre Safari.
3. Toca **Descargar** en cada paquete. Los paquetes son ZIP de hasta unos 400 MB. También puedes bajar solo una
   carpeta o lo añadido en la última semana.
4. Abre MiReproductor: **Añadir > Elegir canciones o ZIP > Descargas**. Elige los paquetes.
5. Cierra la ventana negra del PC y borra los ZIP en la app Archivos: la app ya tiene su copia.

Las canciones repetidas se ignoran, así que puedes importar siempre todo sin miedo a duplicar.

`Enviar musica.bat` usa PowerShell, que ya viene con Windows. No instala nada ni modifica tus archivos.
Solo comparte la música de la carpeta elegida, en una dirección con clave que cambia cada vez y mientras
la ventana está abierta. El envío no va cifrado: úsalo en tu casa, no en redes públicas.

**Si el iPhone no conecta:** comprueba que ambos estén en la misma red, que no sea de invitados y que no haya
VPN activa. Sin router, activa **Compartir Internet** en el iPhone, conecta el PC a esa red y abre de nuevo el programa.

### Otras formas

- **Canciones o carpetas que ya están en el iPhone:** **Añadir > Elegir canciones o ZIP**, o **Elegir carpeta MiMusica** (iOS 18.4 o posterior).
- **Un ZIP hecho por ti** con cualquier programa, de menos de 4 GB, llevado por cualquier medio.
- **Carpeta compartida de Windows:** en la app Archivos, menú de tres puntos > **Conectarse al servidor**. Después elige las canciones desde la app.

## 4. Manual breve

- **Reproducir:** toca una canción y seguirá el resto de esa lista. Reproducir y Aleatorio inician la lista entera.
- **Reproductor completo:** toca la barra inferior. Desliza hacia abajo para cerrarlo.
- **Repetir:** cada toque cambia entre no repetir, repetir la lista y repetir la canción.
- **Cola:** icono de lista, arriba a la derecha. Toca una canción para saltar a ella, arrastra `=` para ordenar o `×` para quitar.
- **Opciones de una canción:** botón `···`. A continuación, cola, playlist o eliminar.
- **Playlists:** créalas en Inicio o con `+` en Biblioteca. Dentro, **Editar** permite ordenar y quitar.
- **Corregir etiquetas:** edítalas en el PC y vuelve a importar el archivo. La app actualiza la canción y conserva sus playlists.
- **Copia de playlists:** **Añadir > Guardar copia** crea un archivo pequeño. Hazlo de vez en cuando. Al restaurarlo e importar otra vez
  la música, cada playlist reconoce sus canciones.

## 5. Qué no permite Safari y qué se hace en su lugar

| No es posible en una PWA de iPhone | Alternativa incluida |
|---|---|
| Recibir archivos desde el PC (no puede abrir un servidor) | El PC ofrece los archivos, Safari los descarga y la app los importa |
| Descargar directamente del PC dentro de la app: una página `https` no puede leer una dirección local `http` | Descargar en Safari y elegir el ZIP en la app |
| Vigilar la carpeta MiMusica y detectar cambios sola | Volver a elegirla: solo entran las canciones nuevas o corregidas. Borrar un archivo de la carpeta no lo borra de la app |
| Reproducir sin copiar los archivos | La música se guarda dentro de la app. Borra los ZIP para no ocupar el doble |
| Garantía total de que iOS no borre los datos | La app pide almacenamiento protegido y ofrece la copia de playlists. Conserva tu música en el PC |
| Controlar el volumen del iPhone | Botones físicos o Centro de control |
| Cambio de canción sin ninguna pausa | Hay una pausa breve |

**Además:**

- **Si borras el icono de la app, se borra su música.** Es lo mismo que desinstalar una app.
- **Pantalla bloqueada:** es el punto más delicado de iOS. Hay fallos conocidos de Safari que detienen la música al
  cambiar de canción. La app aplica las soluciones conocidas, pero una versión futura de iOS podría alterarlo.
  Si se detiene, abre la app y toca reproducir.
- Tras una llamada o una pausa larga, puede hacer falta abrir la app para continuar.
- **Formatos:** MP3, M4A (AAC y ALAC), M4B, AAC, FLAC, WAV, AIFF y CAF. OGG y Opus, según la versión de iOS. No reproduce WMA, APE,
  WavPack, DSD ni archivos con protección. Al terminar de importar se listan los que no entraron.
- **Espacio:** lo decide Safari según el almacenamiento libre. Se consulta en **Añadir > Estado**.

## 6. Qué está comprobado y qué no

**Comprobado, con archivos reales, en Chrome y en WebKit para Linux** (el motor de Safari, aunque no es Safari de iPhone):

- Importar ZIP, MP3, M4A, FLAC y WAV; detectar repetidos y archivos dañados.
- Reproducir y pasar sola a la siguiente canción.
- Abrir la app y reproducir con el servidor apagado; recordar la cola.

**Comprobado solo en Chrome:**

- Cola, repetición, aleatorio, playlists, búsqueda, copia y restauración, y aviso de versión nueva.
- El recorrido completo: descargar del programa del PC e importar en la app.
- Una biblioteca de 5.000 canciones.

**Comprobado en Linux, no en Windows:** el programa del PC, con PowerShell 7 y las reglas del compilador que trae Windows.

**Sin comprobar: requiere tu iPhone y tu PC**

- La instalación desde Safari y el comportamiento con la pantalla bloqueada, el Centro de control, las llamadas y los auriculares.
- La descarga de paquetes grandes en Safari y su importación.
- `Enviar musica.bat` en Windows: selector de carpeta y cortafuegos.

## 7. Modificar la app desde Windows

Son archivos de texto: se editan con cualquier editor y no hay que compilar nada. Para probar en el PC, abre una terminal en esta
carpeta, ejecuta `python -m http.server 8000` y entra en `http://localhost:8000`.

Para publicar un cambio: **cambia `VERSION` en `sw.js`** y sube los archivos a GitHub. La próxima vez que abras la app con
Internet aparecerá **Hay una versión nueva**. Tu música y tus playlists se conservan.

```
index.html, manifest.webmanifest     Página e instalación
sw.js                                Uso sin conexión y versiones
css/estilos.css                      Aspecto. Los colores están al principio
iconos/                              Iconos
js/
  app.js                             Arranque, navegación y actualización
  bd.js                              IndexedDB
  biblioteca.js, catalogo.js         Importar, evitar duplicados, agrupar y buscar
  metadatos.js, zip.js               Etiquetas, carátulas y ZIP
  cola.js, reproductor.js            Orden de reproducción, audio y pantalla de bloqueo
  playlists.js, caratulas.js
  vistas.js, pantalla-reproductor.js, ui.js, util.js
pc/                                  Programa para enviar música desde Windows
  Enviar musica.bat
  archivos/                          Servidor local y sus dos páginas
```

El código QR se genera con [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), de Kazuhiko Arase (licencia MIT).
Es el único componente de terceros y solo lo usa el programa del PC.
