/** Pantallas de la app. Cada función devuelve el contenido de una ruta. */
import { biblioteca, espacioLibre } from "./biblioteca.js";
import { artistaDe } from "./catalogo.js";
import { playlists } from "./playlists.js";
import { reproductor } from "./reproductor.js";
import { canciones, duracionLarga, tamano } from "./util.js";
import { avisar, botonIcono, caratula, confirmar, h, icono, listaLarga, menu, pedirTexto, reordenable, ventana } from "./ui.js";

const enlace = (...partes) => "#/" + partes.map(encodeURIComponent).join("/");
const ir = ruta => { location.hash = ruta; };

// --- Piezas comunes ---

/** Fila de canción. `lista` es lo que seguirá sonando después. */
function filaPista(pista, lista, { numero, quitar, mover } = {}) {
  return h("li", { class: "fila" + (pista.disponible ? "" : " ausente"), "data-pista": pista.id },
    mover && h("span", { class: "asa", "data-mover": "", role: "img", "aria-label": "Arrastra para mover " + pista.titulo }, icono("mover")),
    h("button", {
      type: "button", class: "fila-principal", disabled: !pista.disponible,
      onclick: () => reproductor.pista?.id === pista.id ? reproductor.alternar() : reproductor.reproducir(lista, { elegida: pista }),
    },
      numero ? h("span", { class: "numero" }, String(numero)) : caratula(pista.caratula, pista.album ?? pista.titulo, "nota", "chica"),
      h("span", { class: "textos" }, h("span", { class: "titulo" }, pista.titulo),
        h("span", { class: "detalle" }, pista.disponible ? artistaDe(pista) : "Falta el archivo: vuelve a importarlo")),
      h("span", { class: "marca" }, icono("sonando"))),
    quitar
      ? botonIcono("cerrar", "Quitar " + pista.titulo, quitar)
      : botonIcono("puntos", "Opciones de " + pista.titulo, () => menuPista(pista)));
}

export function menuPista(pista, extra = []) {
  menu(pista.titulo, [
    pista.disponible && { texto: "Reproducir a continuación", icono: "siguiente", accion: () => { reproductor.despues([pista]); avisar("Sonará a continuación"); } },
    pista.disponible && { texto: "Añadir a la cola", icono: "cola", accion: () => { reproductor.encolar([pista]); avisar("Añadida al final de la cola"); } },
    { texto: "Añadir a una playlist", icono: "lista", accion: () => elegirPlaylist([pista]) },
    ...extra,
    pista.disponible && { texto: "Eliminar de la app", icono: "cerrar", peligro: true, accion: async () => {
      if (!await confirmar("¿Eliminar la canción?", `«${pista.titulo}» se borrará de MiReproductor. No se puede deshacer.`, "Eliminar")) return;
      try { await biblioteca.eliminar([pista.id]); avisar("Canción eliminada"); } catch { avisar("No se pudo eliminar. Inténtalo de nuevo."); }
    } },
  ]);
}

/** Pregunta a qué playlist añadir. */
export function elegirPlaylist(pistas) {
  const ids = pistas.map(p => p.id);
  const intentar = async tarea => { try { avisar(await tarea()); } catch { avisar("No se pudo guardar la playlist."); } };
  menu("Añadir a una playlist", [
    { texto: "Nueva playlist", icono: "mas", accion: async () => {
      const nombre = await pedirTexto("Nueva playlist", "", "Crear");
      if (nombre) intentar(async () => `Añadido a «${(await playlists.crear(nombre, ids)).nombre}»`);
    } },
    ...playlists.lista.map(p => ({ texto: p.nombre, icono: "lista", accion: () =>
      intentar(async () => await playlists.anadir(p.id, ids) ? `Añadido a «${p.nombre}»` : `Ya estaba en «${p.nombre}»`) })),
  ]);
}

async function nuevaPlaylist() {
  const nombre = await pedirTexto("Nueva playlist", "", "Crear");
  if (!nombre) return;
  try { ir(enlace("playlist", (await playlists.crear(nombre)).id)); } catch { avisar("No se pudo crear la playlist."); }
}

const botones = pistas => h("div", { class: "fila-botones" },
  h("button", { type: "button", class: "boton principal", disabled: !pistas.some(p => p.disponible), onclick: () => reproductor.reproducir(pistas, { aleatorio: false }) }, icono("tocar"), "Reproducir"),
  h("button", { type: "button", class: "boton", disabled: !pistas.some(p => p.disponible), onclick: () => reproductor.reproducir(pistas, { aleatorio: true }) }, icono("aleatorio"), "Aleatorio"));

function vacio(simbolo, titulo, detalle, boton, accion) {
  return h("div", { class: "vacio" }, icono(simbolo), h("h2", {}, titulo), h("p", {}, detalle),
    boton && h("button", { type: "button", class: "boton principal", onclick: accion }, boton));
}
const sinMusica = () => vacio("nota", "Trae tu música", "Pásala desde tu PC por Wi‑Fi o elige archivos del iPhone.", "Añadir música", () => ir("#/anadir"));

const cabecera = (titulo, ...acciones) => h("header", { class: "cabecera" }, h("h1", {}, titulo), acciones);
const cabeceraInterior = (...acciones) => h("header", { class: "cabecera interior" },
  botonIcono("atras", "Volver", () => history.length > 1 ? history.back() : ir("#/inicio")), h("span", { class: "hueco" }), acciones);

const imagenDe = pistas => pistas.find(p => p.caratula)?.caratula;
const tarjeta = (destino, imagen, titulo, detalle) => h("a", { class: "tarjeta", href: destino }, imagen,
  h("span", { class: "titulo" }, titulo), h("span", { class: "detalle" }, detalle));
const tarjetaAlbum = a => tarjeta(enlace("album", a.id), caratula(a.caratula, a.titulo, "pila"), a.titulo, a.artista);
const tarjetaPlaylist = p => {
  const pistas = biblioteca.catalogo.pistas(p.pistas);
  return tarjeta(enlace("playlist", p.id), caratula(imagenDe(pistas), p.nombre, "lista"), p.nombre, canciones(pistas.length));
};
const filaEnlace = (destino, imagen, titulo, detalle) => h("li", { class: "fila" },
  h("a", { class: "fila-principal", href: destino }, imagen,
    h("span", { class: "textos" }, h("span", { class: "titulo" }, titulo), h("span", { class: "detalle" }, detalle)), icono("derecha")));
const filaArtista = a => filaEnlace(enlace("artista", a.id), caratula(a.caratula, a.nombre, "micro", "chica redonda"), a.nombre, canciones(a.pistas.length));
const filaAlbum = a => filaEnlace(enlace("album", a.id), caratula(a.caratula, a.titulo, "pila", "chica"), a.titulo, a.artista);
const filaPlaylist = p => {
  const pistas = biblioteca.catalogo.pistas(p.pistas);
  return filaEnlace(enlace("playlist", p.id), caratula(imagenDe(pistas), p.nombre, "lista", "chica"), p.nombre, canciones(pistas.length));
};

// --- Inicio ---

export function inicio() {
  const c = biblioteca.catalogo;
  if (!c.canciones.length && !playlists.lista.length) return [cabecera("MiReproductor"), sinMusica()];
  const acceso = (seccion, simbolo, nombre, cantidad) => h("a", { class: "acceso", href: enlace("biblioteca", seccion) },
    icono(simbolo), h("span", { class: "hueco" }, nombre), h("span", { class: "detalle" }, String(cantidad)), icono("derecha"));
  return [
    cabecera("MiReproductor"),
    h("nav", { class: "accesos", "aria-label": "Biblioteca" },
      acceso("canciones", "nota", "Canciones", c.canciones.length),
      acceso("albumes", "pila", "Álbumes", c.albumes.length),
      acceso("artistas", "micro", "Artistas", c.artistas.length)),
    h("h2", {}, "Tus playlists"),
    h("div", { class: "carrusel" }, playlists.lista.map(tarjetaPlaylist),
      h("button", { type: "button", class: "tarjeta nueva", onclick: nuevaPlaylist }, h("div", { class: "caratula" }, icono("mas")), h("span", { class: "titulo" }, "Nueva playlist"))),
    c.recientes.length && [h("h2", {}, "Añadidos hace poco"), h("div", { class: "carrusel" }, c.recientes.map(tarjetaAlbum))],
  ];
}

// --- Biblioteca ---

export function verBiblioteca(seccion = "playlists") {
  const c = biblioteca.catalogo;
  const pestana = (id, nombre) => h("a", { href: enlace("biblioteca", id), "data-reemplaza": "", "aria-current": id === seccion ? "page" : null }, nombre);
  const contenido = {
    playlists: () => playlists.lista.length ? listaLarga(playlists.lista, filaPlaylist)
      : vacio("lista", "Aún no hay playlists", "Crea una y añade canciones con el botón de opciones de cada canción.", "Crear playlist", nuevaPlaylist),
    canciones: () => c.canciones.length ? [botones(c.canciones), listaLarga(c.canciones, p => filaPista(p, c.canciones))] : sinMusica(),
    albumes: () => c.albumes.length ? listaLarga(c.albumes, a => h("li", {}, tarjetaAlbum(a)), "cuadricula")
      : vacio("pila", "No hay álbumes", "Aparecen cuando las canciones traen el nombre del álbum en sus etiquetas."),
    artistas: () => c.artistas.length ? listaLarga(c.artistas, filaArtista) : sinMusica(),
  };
  return [
    cabecera("Biblioteca", botonIcono("mas", "Nueva playlist", nuevaPlaylist)),
    h("nav", { class: "pestanas", "aria-label": "Secciones" }, pestana("playlists", "Playlists"), pestana("canciones", "Canciones"), pestana("albumes", "Álbumes"), pestana("artistas", "Artistas")),
    (contenido[seccion] ?? contenido.playlists)(),
  ];
}

// --- Álbum, artista y playlist ---

const portada = (imagen, simbolo, titulo, detalle, pistas) => h("div", { class: "portada" },
  caratula(imagen, titulo, simbolo), h("h1", {}, titulo), detalle && h("p", { class: "destacado" }, detalle),
  h("p", { class: "detalle" }, `${canciones(pistas.length)}, ${duracionLarga(pistas.reduce((s, p) => s + p.duracion, 0))}`));

const menuColeccion = (titulo, pistas) => botonIcono("puntos", "Opciones", () => menu(titulo, [
  { texto: "Añadir a la cola", icono: "cola", accion: () => { reproductor.encolar(pistas); avisar("Añadidas al final de la cola"); } },
  { texto: "Añadir a una playlist", icono: "lista", accion: () => elegirPlaylist(pistas) },
  { texto: "Eliminar de la app", icono: "cerrar", peligro: true, accion: async () => {
    if (!await confirmar(`¿Eliminar ${canciones(pistas.length)}?`, `Se borrará «${titulo}» de MiReproductor. No se puede deshacer.`, "Eliminar")) return;
    try { await biblioteca.eliminar(pistas.map(p => p.id)); avisar("Eliminado"); } catch { avisar("No se pudo eliminar. Inténtalo de nuevo."); }
  } },
]));

export function album(id) {
  const a = biblioteca.catalogo.albumes.find(x => x.id === id);
  if (!a) return [cabeceraInterior(), vacio("pila", "Álbum no disponible", "Sus canciones ya no están en la biblioteca.")];
  return [cabeceraInterior(menuColeccion(a.titulo, a.pistas)), portada(a.caratula, "pila", a.titulo, a.artista, a.pistas), botones(a.pistas),
    listaLarga(a.pistas, p => filaPista(p, a.pistas, { numero: p.numero ?? a.pistas.indexOf(p) + 1 }))];
}

export function artista(id) {
  const a = biblioteca.catalogo.artistas.find(x => x.id === id);
  if (!a) return [cabeceraInterior(), vacio("micro", "Artista no disponible", "Sus canciones ya no están en la biblioteca.")];
  return [cabeceraInterior(menuColeccion(a.nombre, a.pistas)), portada(a.caratula, "micro", a.nombre, null, a.pistas), botones(a.pistas),
    listaLarga(a.pistas, p => filaPista(p, a.pistas))];
}

let editando = null; // id de la playlist en edición

export function playlist(id, redibujar) {
  const p = playlists.get(id);
  if (!p) return [cabeceraInterior(), vacio("lista", "Playlist no disponible", "Ya no existe.")];
  const pistas = biblioteca.catalogo.pistas(p.pistas), edita = editando === id && pistas.length > 0;
  const guardar = promesa => promesa.catch(() => avisar("No se pudo guardar el cambio."));
  const lista = listaLarga(pistas, x => filaPista(x, pistas, edita ? { mover: true, quitar: () => guardar(playlists.quitar(id, x.id)) } : {}));
  if (edita) {
    lista.asegurar(Infinity);
    reordenable(lista, (desde, hasta) => guardar(playlists.mover(id, p.pistas.indexOf(pistas[desde].id), p.pistas.indexOf(pistas[hasta].id))));
  }
  return [
    cabeceraInterior(
      pistas.length > 0 && h("button", { type: "button", class: "boton-texto", onclick: () => { editando = edita ? null : id; redibujar(); } }, edita ? "Listo" : "Editar"),
      botonIcono("puntos", "Opciones de la playlist", () => menu(p.nombre, [
        { texto: "Cambiar nombre", icono: "nota", accion: async () => { const n = await pedirTexto("Cambiar nombre", p.nombre); if (n) guardar(playlists.renombrar(id, n)); } },
        pistas.length && { texto: "Añadir a la cola", icono: "cola", accion: () => { reproductor.encolar(pistas); avisar("Añadidas al final de la cola"); } },
        { texto: "Eliminar playlist", icono: "cerrar", peligro: true, accion: async () => {
          if (!await confirmar("¿Eliminar la playlist?", `Se eliminará «${p.nombre}». Las canciones seguirán en tu biblioteca.`, "Eliminar")) return;
          history.back();
          guardar(playlists.eliminar(id));
        } },
      ]))),
    portada(imagenDe(pistas), "lista", p.nombre, null, pistas), botones(pistas),
    h("button", { type: "button", class: "boton ancho", onclick: () => elegirCanciones(p) }, icono("mas"), "Añadir canciones"),
    lista,
  ];
}

/** Elige varias canciones de la biblioteca para una playlist. */
function elegirCanciones(p) {
  const elegidas = new Set(), presentes = new Set(p.pistas);
  ventana("pantalla", "Añadir canciones", cerrar => {
    const boton = h("button", { type: "button", class: "boton-texto", disabled: true, onclick: async () => {
      try { await playlists.anadir(p.id, [...elegidas]); cerrar(); avisar(`${canciones(elegidas.size)} en «${p.nombre}»`); } catch { avisar("No se pudo guardar la playlist."); }
    } }, "Añadir");
    const zona = h("div", { class: "desplaza", "data-desplaza": "" });
    const pintar = texto => {
      const c = biblioteca.catalogo, lista = (texto.trim() ? c.buscar(texto).canciones : c.canciones).filter(x => !presentes.has(x.id));
      zona.replaceChildren(lista.length ? listaLarga(lista, x => {
        const fila = h("button", { type: "button", class: "fila-principal", "aria-pressed": String(elegidas.has(x.id)), onclick: () => {
          if (!elegidas.delete(x.id)) elegidas.add(x.id);
          fila.setAttribute("aria-pressed", String(elegidas.has(x.id)));
          boton.disabled = !elegidas.size;
          boton.textContent = elegidas.size ? `Añadir ${elegidas.size}` : "Añadir";
        } }, caratula(x.caratula, x.album ?? x.titulo, "nota", "chica"),
          h("span", { class: "textos" }, h("span", { class: "titulo" }, x.titulo), h("span", { class: "detalle" }, artistaDe(x))), h("span", { class: "casilla" }, icono("hecho")));
        return h("li", { class: "fila" }, fila);
      }) : vacio("nota", "Nada que añadir", texto.trim() ? "Prueba con otra búsqueda." : "Todas tus canciones ya están en esta playlist."));
      zona.scrollTop = 0;
    };
    pintar("");
    return [
      h("header", { class: "barra-ventana" }, h("button", { type: "button", class: "boton-texto", onclick: cerrar }, "Cancelar"), h("h2", {}, "Añadir canciones"), boton),
      h("input", { type: "search", class: "buscador", placeholder: "Buscar en tu biblioteca", "aria-label": "Buscar en tu biblioteca", autocomplete: "off", oninput: e => pintar(e.target.value) }),
      zona,
    ];
  });
}

// --- Buscar ---

let busqueda = "";
export function buscar() {
  const zona = h("div");
  const pintar = () => {
    const r = biblioteca.catalogo.buscar(busqueda), lista = r.canciones;
    if (!busqueda.trim()) return zona.replaceChildren(vacio("lupa", "Busca en tu música", "Escribe una canción, un álbum o un artista."));
    if (!lista.length && !r.albumes.length && !r.artistas.length) return zona.replaceChildren(vacio("lupa", "Sin resultados", "Prueba con menos palabras. Las tildes no importan."));
    zona.replaceChildren(...[
      r.artistas.length && [h("h2", {}, "Artistas"), h("ul", { class: "lista" }, r.artistas.slice(0, 5).map(filaArtista))],
      r.albumes.length && [h("h2", {}, "Álbumes"), h("ul", { class: "lista" }, r.albumes.slice(0, 8).map(filaAlbum))],
      lista.length && [h("h2", {}, "Canciones"), listaLarga(lista, p => filaPista(p, lista))],
    ].filter(Boolean).flat());
    document.dispatchEvent(new Event("filas"));
  };
  const campo = h("input", { type: "search", class: "buscador", value: busqueda, placeholder: "Canciones, álbumes o artistas", "aria-label": "Buscar",
    autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "search", oninput: () => { busqueda = campo.value; pintar(); }, onkeydown: e => { if (e.key === "Enter") campo.blur(); } });
  pintar();
  return [cabecera("Buscar"), campo, zona];
}

// --- Añadir música ---

export function anadir() {
  const importar = async archivos => {
    if (!archivos.length) return;
    // Pide a Safari que no borre los datos si al iPhone le falta espacio.
    navigator.storage?.persist?.().catch(() => {});
    try { const r = await biblioteca.importar([...archivos]); if (r) mostrarResumen(r); } catch { avisar("No se pudo completar la importación."); }
  };
  const selector = (texto, principal, extra) => {
    const campo = h("input", { type: "file", multiple: true, class: "oculto", ...extra, onchange: async () => { const f = [...campo.files]; await importar(f); campo.value = ""; } });
    return h("label", { class: "boton ancho" + (principal ? " principal" : "") }, texto, campo);
  };
  const trabajando = biblioteca.importacion;
  const datos = h("dl", { class: "datos" });
  const dato = (nombre, valor) => { const dd = h("dd", {}, valor); datos.append(h("dt", {}, nombre), dd); return dd; };
  dato("Canciones", String(biblioteca.catalogo.canciones.length));
  dato("Ocupan", tamano(biblioteca.catalogo.canciones.reduce((s, p) => s + p.tamano, 0)));
  const libre = dato("Espacio disponible", "Calculando"), sinRed = dato("Uso sin conexión", "Comprobando"), protegido = dato("Datos protegidos", "Comprobando");
  espacioLibre().then(n => { libre.textContent = n === null ? "Safari no lo informa" : tamano(n); });
  estadoSinConexion().then(si => { sinRed.textContent = si ? "Listo" : "Aún no: abre la app con Internet"; });
  (navigator.storage?.persisted?.() ?? Promise.resolve(false)).then(si => { protegido.textContent = si ? "Sí" : "Sin confirmar"; }, () => { protegido.textContent = "Sin confirmar"; });

  return [
    cabecera("Añadir música"),
    trabajando ? h("section", { class: "bloque", id: "progreso-importar" }, h("h2", {}, "Importando"),
      h("p", { class: "recorta", id: "importar-nombre" }, trabajando.nombre), h("progress", { id: "importar-barra", max: 1 }),
      h("p", { class: "detalle", id: "importar-cuenta" }, ""), h("p", { class: "detalle" }, "Mantén la app abierta hasta que termine."),
      h("button", { type: "button", class: "boton ancho", onclick: () => biblioteca.cancelar() }, "Cancelar"))
    : h("section", { class: "bloque" }, h("h2", {}, "Importar del iPhone"),
      h("p", {}, "Elige canciones sueltas o los ZIP que descargaste de tu PC. Se copian dentro de la app y las repetidas se ignoran."),
      selector("Elegir canciones o ZIP", true, {}),
      "webkitdirectory" in HTMLInputElement.prototype && selector("Elegir carpeta MiMusica", false, { webkitdirectory: true })),
    h("section", { class: "bloque" }, h("h2", {}, "Traer música desde tu PC"),
      h("ol", {}, h("li", {}, "En el PC, abre «Enviar musica» y elige tu carpeta."),
        h("li", {}, "Escanea con la cámara del iPhone el código que aparece. Se abre Safari."),
        h("li", {}, "Toca Descargar en cada paquete y espera a que termine."),
        h("li", {}, "Vuelve aquí, toca «Elegir canciones o ZIP» y busca los paquetes en Descargas."),
        h("li", {}, "Después puedes borrar los ZIP en la app Archivos."))),
    h("section", { class: "bloque" }, h("h2", {}, "Estado"), datos),
    h("section", { class: "bloque" }, h("h2", {}, "Copia de tus playlists"),
      h("p", {}, "Guárdala de vez en cuando en Archivos. No incluye las canciones: al volver a importarlas, cada playlist las reconoce."),
      h("button", { type: "button", class: "boton ancho", onclick: exportar }, "Guardar copia"),
      (() => { const campo = h("input", { type: "file", accept: ".json,application/json", class: "oculto", onchange: () => { const f = campo.files[0]; campo.value = ""; if (f) restaurar(f); } });
        return h("label", { class: "boton ancho" }, "Restaurar copia", campo); })()),
    h("section", { class: "bloque" }, h("h2", {}, "Formatos"),
      h("p", {}, "Compatibles: MP3, M4A (AAC y ALAC), M4B, AAC, FLAC, WAV, AIFF y CAF. OGG y Opus dependen de la versión de iOS."),
      h("p", {}, "No compatibles: WMA, APE, WavPack, DSD y archivos con protección.")),
  ];
}

/** Actualiza el avance sin redibujar la pantalla. */
export function pintarAvance() {
  const t = biblioteca.importacion, nombre = document.getElementById("importar-nombre");
  if (!t || !nombre) return;
  nombre.textContent = t.nombre;
  const barra = document.getElementById("importar-barra");
  if (t.total) barra.value = t.hechas / t.total;
  document.getElementById("importar-cuenta").textContent = t.total ? `${t.hechas} de ${t.total}` : "";
}

function mostrarResumen(r) {
  const partes = [r.nuevas && `${canciones(r.nuevas)} ${r.nuevas === 1 ? "nueva" : "nuevas"}`, r.actualizadas && `${canciones(r.actualizadas)} con etiquetas actualizadas`,
    r.repetidas && `${canciones(r.repetidas)} que ya tenías`].filter(Boolean);
  if (!r.omitidas.length && !r.detenida) return avisar(partes.join(", ") || "No se encontraron canciones");
  ventana("cuadro", "Resultado de la importación", cerrar => [
    h("h2", {}, r.detenida ? "Importación incompleta" : "Importación terminada"), r.detenida && h("p", {}, r.detenida), partes.length > 0 && h("p", {}, partes.join(", ") + "."),
    r.omitidas.length > 0 && [h("p", {}, `Sin importar: ${r.omitidas.length}`), h("ul", { class: "omitidas" }, r.omitidas.slice(0, 200).map(o => h("li", {}, h("strong", {}, o.nombre), h("span", {}, o.motivo))))],
    h("div", { class: "fila-botones" }, h("button", { type: "button", class: "boton principal", onclick: cerrar }, "Aceptar")),
  ]);
}

async function exportar() {
  const nombre = `MiReproductor-playlists-${new Date().toISOString().slice(0, 10)}.json`;
  const archivo = new File([playlists.exportar(id => biblioteca.pista(id))], nombre, { type: "application/json" });
  if (navigator.canShare?.({ files: [archivo] })) {
    try { return await navigator.share({ files: [archivo] }); } catch (e) { if (e.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(archivo);
  h("a", { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function restaurar(archivo) {
  try {
    const r = await playlists.restaurar(await archivo.text());
    await biblioteca.recordar(r.canciones);
    avisar(r.cantidad === 1 ? "1 playlist restaurada" : `${r.cantidad} playlists restauradas`);
  } catch (e) { avisar(e.message || "No se pudo restaurar la copia."); }
}

async function estadoSinConexion() {
  try { return !!(await caches.match("index.html")) && !!(await navigator.serviceWorker.getRegistration())?.active; } catch { return false; }
}

// --- Instalación ---

export function instalar(continuar) {
  return h("div", { class: "instalar" }, h("img", { src: "iconos/icono-192.png", width: 96, height: 96, alt: "" }), h("h1", {}, "Instala MiReproductor"),
    h("p", {}, "Añádelo a la pantalla de inicio desde Safari. Se abre como una app, funciona sin Internet y no caduca."),
    h("ol", {}, h("li", {}, "Toca Compartir ", icono("compartir"), " en Safari. Si no lo ves, está en el menú de tres puntos."),
      h("li", {}, "Elige «Añadir a pantalla de inicio» o «Agregar a Inicio»."), h("li", {}, "Si aparece «Abrir como app web», déjalo activado y confirma."),
      h("li", {}, "Abre MiReproductor desde su icono, la primera vez con Internet.")),
    h("p", { class: "detalle" }, "Importa la música desde la app instalada. Lo que guardes en esta pestaña de Safari no pasa a ella."),
    h("button", { type: "button", class: "boton-texto", onclick: continuar }, "Usar en Safari sin instalar"));
}
