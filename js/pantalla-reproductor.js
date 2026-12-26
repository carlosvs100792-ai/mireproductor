/** Reproductor compacto, reproductor completo y cola. */
import { biblioteca } from "./biblioteca.js";
import { artistaDe } from "./catalogo.js";
import { reproductor } from "./reproductor.js";
import { reloj } from "./util.js";
import { botonIcono, caratula, h, icono, reordenable, ventana } from "./ui.js";
import { elegirPlaylist } from "./vistas.js";

const cambiarIcono = (boton, nombre, etiqueta) => {
  if (boton.dataset.icono === nombre) return;
  boton.dataset.icono = nombre;
  boton.setAttribute("aria-label", etiqueta);
  boton.replaceChildren(icono(nombre));
};

// --- Compacto ---

export function montarMini(caja) {
  const abrir = h("button", { type: "button", class: "mini-abrir", "aria-label": "Abrir reproductor", onclick: abrirReproductor });
  const boton = botonIcono("tocar", "Reproducir", () => reproductor.alternar());
  const barra = h("div", { class: "mini-avance" });
  caja.append(abrir, boton, botonIcono("siguiente", "Siguiente", () => reproductor.siguiente()), barra);
  let mostrada;
  const pintar = () => {
    const p = reproductor.pista;
    caja.hidden = !p;
    if (!p) { mostrada = null; return; }
    if (mostrada !== p) {
      mostrada = p;
      abrir.replaceChildren(caratula(p.caratula, p.album ?? p.titulo, "nota", "chica"),
        h("span", { class: "textos" }, h("span", { class: "titulo" }, p.titulo), h("span", { class: "detalle" }, artistaDe(p))));
    }
    cambiarIcono(boton, reproductor.sonando ? "pausa" : "tocar", reproductor.sonando ? "Pausar" : "Reproducir");
    avance();
  };
  const avance = () => { barra.style.transform = `scaleX(${reproductor.duracion ? Math.min(1, reproductor.tiempo / reproductor.duracion) : 0})`; };
  reproductor.escuchar(pintar);
  reproductor.audio.addEventListener("timeupdate", avance);
  pintar();
}

// --- Completo ---

let abierto = null;
export function abrirReproductor() {
  if (abierto || !reproductor.pista) return;
  let mostrada, arrastrando = false;
  const fondo = h("div", { class: "fondo-difuso" }), arte = h("div", { class: "arte" });
  const album = h("span", { class: "recorta" }), titulo = h("h1", {}), artista = h("p", {});
  const barra = h("input", { type: "range", min: 0, max: 1000, step: 1, value: 0, "aria-label": "Progreso" });
  const pasado = h("span"), resta = h("span");
  const tocar = botonIcono("tocar", "Reproducir", () => reproductor.alternar(), "gigante");
  const aleatorio = botonIcono("aleatorio", "Aleatorio", () => reproductor.alternarAleatorio());
  const repetir = botonIcono("repetir", "Repetir", () => reproductor.cambiarRepetir());

  const tiempo = segundos => {
    const total = reproductor.duracion, t = Math.min(segundos, total);
    pasado.textContent = reloj(t);
    resta.textContent = "-" + reloj(total - t);
    barra.style.setProperty("--parte", total ? t / total : 0);
    barra.setAttribute("aria-valuetext", `${reloj(t)} de ${reloj(total)}`);
    if (!arrastrando) barra.value = total ? t / total * 1000 : 0;
  };
  // La canción se mueve al soltar, para no entrecortar el sonido.
  barra.addEventListener("input", () => { arrastrando = true; tiempo(barra.value / 1000 * reproductor.duracion); });
  barra.addEventListener("change", () => { arrastrando = false; reproductor.buscar(barra.value / 1000 * reproductor.duracion); });

  const pintar = () => {
    const p = reproductor.pista;
    if (!p) return d.close();
    if (mostrada !== p) {
      mostrada = p;
      arrastrando = false;
      arte.replaceChildren(caratula(p.caratula, p.album ?? p.titulo));
      fondo.replaceChildren(caratula(p.caratula, p.album ?? p.titulo));
      titulo.textContent = p.titulo;
      artista.textContent = artistaDe(p);
      album.textContent = p.album ?? "Sonando";
    }
    cambiarIcono(tocar, reproductor.sonando ? "pausa" : "tocar", reproductor.sonando ? "Pausar" : "Reproducir");
    const { aleatorio: mezcla, repetir: modo } = reproductor.cola;
    aleatorio.setAttribute("aria-pressed", String(mezcla));
    cambiarIcono(repetir, modo === "una" ? "repetirUna" : "repetir", { no: "Repetir: no", todas: "Repetir: toda la lista", una: "Repetir: esta canción" }[modo]);
    repetir.setAttribute("aria-label", { no: "Repetir: no", todas: "Repetir: toda la lista", una: "Repetir: esta canción" }[modo]);
    repetir.setAttribute("aria-pressed", String(modo !== "no"));
    if (!arrastrando) tiempo(reproductor.tiempo);
  };
  const avance = () => { if (!arrastrando) tiempo(reproductor.tiempo); };

  const d = abierto = ventana("pantalla reproductor", "Reproductor", cerrar => [
    fondo,
    h("header", { class: "barra-ventana" }, botonIcono("abajo", "Cerrar reproductor", cerrar), album, botonIcono("cola", "Ver cola", abrirCola)),
    arte,
    h("div", { class: "controles" },
      h("div", { class: "nombre" }, h("div", {}, titulo, artista), botonIcono("mas", "Añadir a una playlist", () => elegirPlaylist([reproductor.pista]))),
      barra, h("div", { class: "tiempos" }, pasado, resta),
      h("div", { class: "botones" }, aleatorio, botonIcono("anterior", "Anterior", () => reproductor.anterior(), "grande"), tocar,
        botonIcono("siguiente", "Siguiente", () => reproductor.siguiente(), "grande"), repetir)),
  ]);
  cerrarDeslizando(d);
  const quitar = reproductor.escucharMientras(pintar);
  reproductor.audio.addEventListener("timeupdate", avance);
  d.addEventListener("close", () => { quitar(); reproductor.audio.removeEventListener("timeupdate", avance); abierto = null; });
  pintar();
}

/** Deslizar hacia abajo cierra la ventana. */
function cerrarDeslizando(d) {
  let inicio = null;
  d.addEventListener("touchstart", e => { inicio = e.touches.length === 1 && !e.target.closest("input") ? e.touches[0].clientY : null; }, { passive: true });
  d.addEventListener("touchmove", e => {
    if (inicio === null) return;
    const y = Math.max(0, e.touches[0].clientY - inicio);
    d.style.transform = y > 8 ? `translateY(${y}px)` : "";
  }, { passive: true });
  const fin = e => {
    if (inicio === null) return;
    const y = e.changedTouches[0].clientY - inicio;
    inicio = null;
    d.style.transform = "";
    if (e.type === "touchend" && y > 130) d.close();
  };
  d.addEventListener("touchend", fin);
  d.addEventListener("touchcancel", fin);
}

// --- Cola ---

function abrirCola() {
  const zona = h("div", { class: "desplaza", "data-desplaza": "" });
  const fila = (p, detalle, ...extra) => [caratula(p.caratula, p.album ?? p.titulo, "nota", "chica"),
    h("span", { class: "textos" }, h("span", { class: "titulo" }, p.titulo), h("span", { class: "detalle" }, detalle)), ...extra];
  let ultima = "";
  const pintar = () => {
    const { cola } = reproductor, actual = reproductor.pista;
    const firma = [cola.actual?.id, ...cola.siguientes.map(e => e.id)].join();
    if (firma === ultima) return;
    ultima = firma;
    const siguientes = cola.siguientes.slice(0, 300);
    const lista = h("ul", { class: "lista" }, siguientes.map(e => {
      const p = biblioteca.pista(e.pista);
      return h("li", { class: "fila" }, h("span", { class: "asa", "data-mover": "", role: "img", "aria-label": "Arrastra para mover " + p.titulo }, icono("mover")),
        h("button", { type: "button", class: "fila-principal", onclick: () => reproductor.saltar(e.id) }, fila(p, artistaDe(p))),
        botonIcono("cerrar", "Quitar " + p.titulo, () => reproductor.quitarDeCola(e.id)));
    }));
    reordenable(lista, (desde, hasta) => reproductor.moverEnCola(desde, hasta));
    const punto = zona.scrollTop;
    zona.replaceChildren(...[
      actual && [h("h2", {}, "Sonando ahora"), h("ul", { class: "lista" }, h("li", { class: "fila actual" }, h("div", { class: "fila-principal" }, fila(actual, artistaDe(actual)))))],
      h("h2", {}, "A continuación"),
      siguientes.length ? lista : h("p", { class: "detalle margen" }, "No hay más canciones en la cola."),
      cola.siguientes.length > 300 && h("p", { class: "detalle margen" }, `Y ${cola.siguientes.length - 300} más.`),
    ].flat().filter(Boolean));
    zona.scrollTop = punto;
  };
  const quitar = reproductor.escucharMientras(pintar);
  const d = ventana("pantalla", "Cola", cerrar => [
    h("header", { class: "barra-ventana" }, h("button", { type: "button", class: "boton-texto", onclick: cerrar }, "Cerrar"), h("h2", {}, "Cola"),
      h("button", { type: "button", class: "boton-texto", onclick: () => reproductor.vaciarCola() }, "Vaciar")), zona]);
  d.addEventListener("close", quitar);
  pintar();
}
