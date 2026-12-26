/** Arranque, navegación y actualización de la app. */
import { biblioteca } from "./biblioteca.js";
import { playlists } from "./playlists.js";
import { reproductor } from "./reproductor.js";
import { montarMini } from "./pantalla-reproductor.js";
import { avisar, h, icono } from "./ui.js";
import * as vistas from "./vistas.js";

const principal = document.getElementById("principal");
const PESTANAS = [["inicio", "casa", "Inicio"], ["biblioteca", "pila", "Biblioteca"], ["buscar", "lupa", "Buscar"], ["anadir", "mas", "Añadir"]];
const posiciones = new Map(); // ruta -> { punto, filas }: para volver donde estaba la lista
let rutaActual = null;

// --- Navegación ---

function contenido([pagina, valor]) {
  switch (pagina) {
    case "biblioteca": return vistas.verBiblioteca(valor);
    case "album": return vistas.album(valor);
    case "artista": return vistas.artista(valor);
    case "playlist": return vistas.playlist(valor, dibujar);
    case "buscar": return vistas.buscar();
    case "anadir": return vistas.anadir();
    default: return vistas.inicio();
  }
}

function recordarPosicion() {
  if (rutaActual) posiciones.set(rutaActual, { punto: principal.scrollTop, filas: principal.querySelector(".lista, .cuadricula")?.children.length ?? 0 });
}

function dibujar() {
  const ruta = location.hash || "#/inicio", partes = ruta.slice(2).split("/").map(decodeURIComponent);
  recordarPosicion();
  // Mientras se escribe en el buscador no se redibuja: se perdería el teclado.
  if (ruta === rutaActual && partes[0] === "buscar" && document.activeElement?.type === "search") return;
  principal.replaceChildren(...[contenido(partes)].flat(4).filter(Boolean));
  const previa = posiciones.get(ruta);
  principal.querySelectorAll(".lista, .cuadricula").forEach(l => l.asegurar?.(previa?.filas ?? 0));
  principal.scrollTop = previa?.punto ?? 0;
  rutaActual = ruta;
  const activa = PESTANAS.some(([id]) => id === partes[0]) ? partes[0] : ["album", "artista", "playlist"].includes(partes[0]) ? "biblioteca" : "inicio";
  document.querySelectorAll("#pestanas a").forEach(a => a.id === "ir-" + activa ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  vistas.pintarAvance();
  marcarActual();
}

/** Resalta la canción que suena en las listas visibles. */
function marcarActual() {
  const id = reproductor.pista?.id;
  principal.classList.toggle("en-pausa", !reproductor.sonando);
  principal.querySelectorAll("[data-pista]").forEach(f => f.classList.toggle("actual", f.dataset.pista === id));
}

function montar() {
  document.getElementById("pestanas").append(...PESTANAS.map(([id, simbolo, nombre]) => h("a", {
    id: "ir-" + id, href: "#/" + id, onclick: () => { if (location.hash === "#/" + id) principal.scrollTo({ top: 0, behavior: "smooth" }); },
  }, icono(simbolo), h("span", {}, nombre))));
  montarMini(document.getElementById("mini"));

  // Cambiar de sección dentro de Biblioteca no debe llenar el historial.
  principal.addEventListener("click", e => {
    const a = e.target.closest("a[data-reemplaza]");
    if (a) { e.preventDefault(); location.replace(a.href); }
  });
  addEventListener("hashchange", dibujar);
  document.addEventListener("filas", marcarActual);
  new MutationObserver(marcarActual).observe(principal, { childList: true, subtree: true });
  biblioteca.escuchar(motivo => motivo === "avance" ? vistas.pintarAvance() : dibujar());
  playlists.escuchar(dibujar);
  reproductor.escuchar(marcarActual);
  reproductor.mensaje.escuchar(avisar);
}

// --- Funcionamiento sin conexión y actualizaciones ---

async function registrar() {
  if (!("serviceWorker" in navigator)) return;
  const habia = !!navigator.serviceWorker.controller;
  let recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!habia || recargando) return; // La primera instalación no necesita recargar.
    recargando = true;
    location.reload();
  });
  try {
    const registro = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
    const ofrecer = () => {
      if (!registro.waiting || !habia || document.getElementById("version")) return;
      document.body.append(h("div", { id: "version", role: "status" }, "Hay una versión nueva",
        h("button", { type: "button", class: "boton principal", onclick: () => { reproductor.guardar(); registro.waiting?.postMessage("activar"); } }, "Actualizar")));
    };
    ofrecer();
    registro.addEventListener("updatefound", () => registro.installing?.addEventListener("statechange", ofrecer));
  } catch { /* Sin red o en modo privado: la app sigue funcionando en esta sesión. */ }
}

// --- Arranque ---

async function arrancar() {
  registrar();
  biblioteca.protegidos = () => playlists.usadas;
  try {
    await Promise.all([biblioteca.cargar(), playlists.cargar()]);
  } catch {
    principal.replaceChildren(h("div", { class: "vacio" }, h("h2", {}, "No se pudo abrir la biblioteca"),
      h("p", {}, "Cierra la app por completo y ábrela de nuevo. En navegación privada no puede guardar música."),
      h("button", { type: "button", class: "boton principal", onclick: () => location.reload() }, "Reintentar")));
    return;
  }
  montar();
  dibujar();
  await reproductor.restaurar();
}

const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
if (esIOS && !instalada) {
  registrar();
  document.body.classList.add("sin-instalar");
  principal.replaceChildren(vistas.instalar(() => { document.body.classList.remove("sin-instalar"); arrancar(); }));
} else {
  arrancar();
}
