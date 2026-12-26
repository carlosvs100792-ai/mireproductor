/** Piezas de interfaz: elementos, iconos, menús, ventanas y listas. */
import { direccion } from "./caratulas.js";

/** h("button", { class: "x", onclick: f }, "texto", hijo) */
export function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave.startsWith("on")) e.addEventListener(clave.slice(2), valor);
    else if (clave === "class") e.className = valor;
    else e.setAttribute(clave, valor === true ? "" : valor);
  }
  e.append(...hijos.flat(3).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}

const TRAZOS = {
  casa: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  pila: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M6.5 6h11M9 3h6"/>',
  lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  nota: '<circle cx="7" cy="18" r="2.6"/><circle cx="17" cy="16" r="2.6"/><path d="M9.6 18V6l10-2v12"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.500V21"/>',
  lista: '<path d="M4 6h12M4 11h12M4 16h7"/><circle cx="16.500" cy="18" r="2.200"/><path d="M18.700 18v-6.500l2.300-.7"/>',
  cola: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  puntos: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
  tocar: '<path d="M7 4.500v15a.6.6 0 0 0 .9.5l12-7.500a.6.6 0 0 0 0-1l-12-7.500a.6.6 0 0 0-.9.5z" fill="currentColor" stroke="none"/>',
  pausa: '<g fill="currentColor" stroke="none"><rect x="6" y="4.500" width="4.200" height="15" rx="1"/><rect x="13.800" y="4.500" width="4.200" height="15" rx="1"/></g>',
  siguiente: '<g fill="currentColor" stroke="none"><path d="M5 5.500v13a.6.6 0 0 0 .95.5L15 12.500a.6.6 0 0 0 0-1L5.950 5a.6.6 0 0 0-.95.5z"/><rect x="16.500" y="5" width="2.800" height="14" rx="1"/></g>',
  anterior: '<g fill="currentColor" stroke="none"><path d="M19 5.500v13a.6.6 0 0 1-.95.5L9 12.500a.6.6 0 0 1 0-1L18.050 5a.6.6 0 0 1 .95.5z"/><rect x="4.700" y="5" width="2.800" height="14" rx="1"/></g>',
  aleatorio: '<path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.500 9.700C14.500 8.200 15.700 7 17.500 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  repetir: '<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3"/>',
  repetirUna: '<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3M10.800 10.500 12.300 9.500v5"/>',
  abajo: '<path d="m6 9 6 6 6-6"/>',
  atras: '<path d="m15 5-7 7 7 7"/>',
  derecha: '<path d="m9 5 7 7-7 7"/>',
  cerrar: '<path d="m6 6 12 12M18 6 6 18"/>',
  mover: '<path d="M5 9h14M5 15h14"/>',
  hecho: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  sonando: '<path d="M5 10v4M9.700 6v12M14.300 9v6M19 7v10"/>',
  carpeta: '<path d="M3.500 7a2 2 0 0 1 2-2H9l2 2.500h7.500a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  compartir: '<path d="M12 15V3.500M8 7l4-3.500L16 7M7 11H5.500v9h13v-9H17"/>',
};
export function icono(nombre) {
  const caja = document.createElement("span");
  caja.className = "icono";
  caja.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[nombre]}</svg>`;
  return caja;
}
export const botonIcono = (nombre, etiqueta, accion, clase = "") =>
  h("button", { class: "boton-icono " + clase, type: "button", "aria-label": etiqueta, onclick: accion }, icono(nombre));

/** Carátula cuadrada. Sin imagen, muestra un color estable para cada disco. */
export function caratula(id, semilla, simbolo = "nota", clase = "") {
  let tono = 7;
  for (const c of semilla ?? "") tono = (tono * 31 + c.codePointAt(0)) % 360;
  const caja = h("div", { class: "caratula " + clase }, icono(simbolo));
  caja.style.setProperty("--tono", tono);
  if (id) direccion(id).then(url => {
    if (!url) return;
    const img = h("img", { alt: "", src: url, decoding: "async", draggable: "false" });
    img.onerror = () => img.remove();
    caja.append(img);
  });
  return caja;
}

// --- Avisos y ventanas ---

let reloj;
export function avisar(texto) {
  const e = document.getElementById("aviso");
  // Una ventana abierta tapa todo lo demás: el aviso se muestra dentro de ella.
  ([...document.querySelectorAll("dialog[open]")].pop() ?? document.body).append(e);
  e.textContent = texto;
  e.classList.add("visible");
  clearTimeout(reloj);
  reloj = setTimeout(() => e.classList.remove("visible"), Math.max(2200, texto.length * 60));
}

/** Abre una ventana. `construir(cerrar)` devuelve su contenido. Se cierra tocando fuera. */
export function ventana(clase, etiqueta, construir) {
  const d = h("dialog", { class: clase, "aria-label": etiqueta });
  const cerrar = () => d.close();
  d.append(...[construir(cerrar)].flat(5).filter(Boolean));
  d.addEventListener("click", e => { if (e.target === d) cerrar(); });
  d.addEventListener("close", () => {
    const aviso = d.querySelector("#aviso");
    if (aviso) document.body.append(aviso);
    d.remove();
  });
  document.body.append(d);
  d.showModal();
  return d;
}

/** Menú inferior. opciones: [{ texto, icono, accion, peligro }] */
export function menu(titulo, opciones) {
  ventana("hoja", titulo, cerrar => [
    h("p", { class: "hoja-titulo" }, titulo),
    opciones.filter(Boolean).map(o => h("button", {
      type: "button", class: "opcion" + (o.peligro ? " peligro" : ""),
      onclick: () => { cerrar(); o.accion(); },
    }, icono(o.icono ?? "derecha"), o.texto)),
    h("button", { type: "button", class: "opcion cancelar", onclick: cerrar }, "Cancelar"),
  ]);
}

/** Pide un texto. Devuelve null si se cancela. */
export function pedirTexto(titulo, valor = "", boton = "Guardar") {
  return new Promise(resolver => {
    let respuesta = null;
    const campo = h("input", { type: "text", value: valor, maxlength: 100, "aria-label": titulo, autocomplete: "off", enterkeyhint: "done" });
    const d = ventana("cuadro", titulo, cerrar => h("form", {
      onsubmit: e => { e.preventDefault(); if (campo.value.trim()) { respuesta = campo.value; cerrar(); } },
    }, h("h2", {}, titulo), campo, h("div", { class: "fila-botones" },
      h("button", { type: "button", class: "boton", onclick: cerrar }, "Cancelar"),
      h("button", { type: "submit", class: "boton principal" }, boton))));
    d.addEventListener("close", () => resolver(respuesta));
    campo.focus();
    campo.select();
  });
}

export function confirmar(titulo, detalle, boton) {
  return new Promise(resolver => {
    let si = false;
    const d = ventana("cuadro", titulo, cerrar => [
      h("h2", {}, titulo), h("p", {}, detalle),
      h("div", { class: "fila-botones" },
        h("button", { type: "button", class: "boton", onclick: cerrar }, "Cancelar"),
        h("button", { type: "button", class: "boton destructivo", onclick: () => { si = true; cerrar(); } }, boton)),
    ]);
    d.addEventListener("close", () => resolver(si));
  });
}

// --- Listas ---

/** Dibuja listas largas por tandas, a medida que se acercan a la pantalla. */
export function listaLarga(elementos, crear, clase = "lista") {
  const ul = h("ul", { class: clase }), fin = h("li", { class: "centinela", "aria-hidden": "true" });
  let hechos = 0;
  const seguir = cantidad => {
    ul.append(...elementos.slice(hechos, hechos + cantidad).map(crear));
    hechos += cantidad;
    if (hechos < elementos.length) ul.append(fin); else { fin.remove(); vigia.disconnect(); }
  };
  const vigia = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { seguir(80); if (hechos < elementos.length) { vigia.unobserve(fin); vigia.observe(fin); } } }, { rootMargin: "1200px" });
  /** Dibuja al menos `cantidad`, para volver al punto donde estaba la lista. */
  ul.asegurar = cantidad => { while (hechos < Math.min(cantidad, elementos.length)) seguir(80); };
  seguir(40);
  if (hechos < elementos.length) vigia.observe(fin);
  return ul;
}

/** Permite reordenar una lista arrastrando los elementos [data-mover]. */
export function reordenable(ul, alMover) {
  ul.addEventListener("pointerdown", inicio => {
    const asa = inicio.target.closest("[data-mover]");
    if (!asa || !ul.contains(asa)) return;
    inicio.preventDefault();
    const fila = asa.closest("li"), filas = [...ul.children].filter(x => !x.classList.contains("centinela"));
    const desde = filas.indexOf(fila), alto = fila.getBoundingClientRect().height;
    const caja = ul.closest("[data-desplaza]");
    const base = inicio.clientY + (caja?.scrollTop ?? 0);
    let hasta = desde, y = inicio.clientY, activo = true;
    asa.setPointerCapture(inicio.pointerId);
    fila.classList.add("arrastrando");

    const colocar = () => {
      const delta = y + (caja?.scrollTop ?? 0) - base;
      fila.style.transform = `translateY(${delta}px)`;
      hasta = Math.min(filas.length - 1, Math.max(0, desde + Math.round(delta / alto)));
      filas.forEach((f, i) => {
        if (f === fila) return;
        const salto = i > desde && i <= hasta ? -alto : i < desde && i >= hasta ? alto : 0;
        f.style.transform = salto ? `translateY(${salto}px)` : "";
      });
    };
    // Cerca de los bordes, la lista se desplaza sola.
    const rodar = () => {
      if (!activo) return;
      const r = caja?.getBoundingClientRect();
      if (r) { const paso = y < r.top + 70 ? -8 : y > r.bottom - 70 ? 8 : 0; if (paso) { caja.scrollTop += paso; colocar(); } }
      requestAnimationFrame(rodar);
    };
    const mover = e => { y = e.clientY; colocar(); };
    const soltar = e => {
      activo = false;
      asa.removeEventListener("pointermove", mover);
      filas.forEach(f => { f.style.transform = ""; });
      fila.classList.remove("arrastrando");
      if (e.type === "pointerup" && hasta !== desde) alMover(desde, hasta);
    };
    asa.addEventListener("pointermove", mover);
    asa.addEventListener("pointerup", soltar, { once: true });
    asa.addEventListener("pointercancel", soltar, { once: true });
    requestAnimationFrame(rodar);
  });
}
