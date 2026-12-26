/** Biblioteca: importa canciones, evita duplicados y las guarda dentro de la app. */
import * as bd from "./bd.js";
import { Catalogo } from "./catalogo.js";
import { huella, leerEtiquetas } from "./metadatos.js";
import { leerZip } from "./zip.js";
import { carpetaDe, Emisor, FORMATOS, IMAGENES, NO_COMPATIBLES, nombreDe, partir, PORTADAS, sha } from "./util.js";

const RESERVA = 60e6; // Margen libre que se deja en el espacio de la app.

class Biblioteca extends Emisor {
  catalogo = new Catalogo([]);
  /** Avance de la importación en curso, o null. */
  importacion = null;
  /** Ids que alguna playlist necesita aunque falte el archivo. Lo conecta app.js. */
  protegidos = () => new Set();
  #pistas = new Map();
  #cancelar = false;

  async cargar() {
    const [pistas, audio] = await Promise.all([bd.leerTodo("pistas"), bd.claves("audio")]);
    const presentes = new Set(audio);
    // Si el sistema borró algún archivo, la canción se marca en lugar de fallar al sonar.
    for (const p of pistas) this.#pistas.set(p.id, { ...p, disponible: presentes.has(p.id) });
    this.#publicar();
  }
  #publicar() {
    this.catalogo = new Catalogo([...this.#pistas.values()]);
    this.emitir();
  }

  pista(id) { return this.#pistas.get(id); }
  async audio(id) { return bd.desempaquetar(await bd.leer("audio", id)); }

  // --- Importar ---

  cancelar() { this.#cancelar = true; }

  /** @param {File[]} archivos canciones, carpetas o ZIP. Devuelve un resumen. */
  async importar(archivos) {
    if (this.importacion) return null;
    this.#cancelar = false;
    const resumen = { nuevas: 0, actualizadas: 0, repetidas: 0, omitidas: [], detenida: null };
    const avance = this.importacion = { hechas: 0, total: 0, nombre: "Leyendo archivos", resumen };
    this.emitir();
    let pantalla;
    try { pantalla = await navigator.wakeLock?.request("screen"); } catch {}
    try {
      const { audios, imagenes } = await this.#reunir(archivos, resumen);
      avance.total = audios.length;
      let publicado = performance.now();
      for (const fuente of audios) {
        if (this.#cancelar) { resumen.detenida = "Se canceló la importación."; break; }
        avance.nombre = nombreDe(fuente.ruta);
        this.emitir("avance");
        try {
          await this.#importarUna(fuente, imagenes, resumen);
        } catch (error) {
          if (error?.name === "QuotaExceededError") {
            resumen.detenida = "No queda espacio para más música. Libera espacio en el iPhone y vuelve a importar: las que ya están no se repiten.";
            break;
          }
          resumen.omitidas.push({ nombre: fuente.ruta, motivo: error?.motivo ?? "No se pudo leer" });
        }
        avance.hechas++;
        if (performance.now() - publicado > 4000) { this.#publicar(); publicado = performance.now(); }
      }
    } finally {
      pantalla?.release().catch(() => {});
      this.importacion = null;
      this.#publicar();
    }
    return resumen;
  }

  /** Abre los ZIP y separa canciones, portadas y lo que no sirve. */
  async #reunir(archivos, resumen) {
    const audios = [], imagenes = new Map();
    const clasificar = f => {
      const nombre = nombreDe(f.ruta), [base, ext] = partir(nombre);
      if (nombre.startsWith(".")) return;
      if (FORMATOS[ext]) audios.push(f);
      else if (NO_COMPATIBLES.has(ext)) resumen.omitidas.push({ nombre: f.ruta, motivo: `Safari no reproduce archivos ${ext.toUpperCase()}` });
      else if (IMAGENES[ext] && PORTADAS.has(base.toLowerCase())) imagenes.set(carpetaDe(f.ruta), f);
    };
    for (const archivo of archivos) {
      if (partir(archivo.name)[1] === "zip") {
        try { (await leerZip(archivo)).forEach(clasificar); }
        catch (error) { resumen.omitidas.push({ nombre: archivo.name, motivo: error.message }); }
      } else {
        clasificar({ ruta: archivo.webkitRelativePath || archivo.name, tamano: archivo.size, abrir: async () => archivo });
      }
    }
    return { audios, imagenes };
  }

  async #importarUna(fuente, imagenes, resumen) {
    const nombre = nombreDe(fuente.ruta), carpeta = carpetaDe(fuente.ruta), tipo = FORMATOS[partir(nombre)[1]];
    const origen = await fuente.abrir();
    if (!origen.size) throw { motivo: "Archivo vacío" };
    const datos = await leerEtiquetas(origen, nombre);
    const id = await huella(origen, datos.inicio, datos.fin);
    const previa = this.#pistas.get(id);

    const campos = {
      titulo: datos.titulo, artista: datos.artista, album: datos.album, artistaAlbum: datos.artistaAlbum,
      numero: datos.numero, disco: datos.disco,
    };
    if (previa?.disponible) {
      // Mismo sonido: o es una copia, o es la misma canción con las etiquetas corregidas.
      const iguales = Object.keys(campos).every(k => (previa[k] ?? null) === (campos[k] ?? null));
      if (iguales || origen.size === previa.tamano) { resumen.repetidas++; return; }
    }

    const libre = await espacioLibre();
    if (libre !== null && libre < origen.size + RESERVA) throw Object.assign(new Error(), { name: "QuotaExceededError" });

    // Copia independiente: el archivo elegido puede desaparecer en cuanto se cierre el selector.
    const blob = origen.size < 150e6 ? new Blob([await origen.arrayBuffer()], { type: tipo }) : origen.slice(0, origen.size, tipo);
    const duracion = previa?.duracion || await medir(blob);

    let imagen = datos.imagen;
    if (!imagen && imagenes.has(carpeta)) {
      try { imagen = await imagenes.get(carpeta).abrir(); } catch {}
    }
    const caratula = imagen ? await prepararCaratula(imagen) : null;

    const pista = { id, ...campos, duracion, carpeta, archivo: nombre, tamano: origen.size,
                    caratula: caratula?.id ?? previa?.caratula, agregada: previa?.agregada ?? Date.now(), disponible: true };
    const [archivo, portada] = [await bd.empaquetar(blob), caratula && await bd.empaquetar(caratula.blob)];
    // Todo o nada: nunca queda una canción sin su archivo.
    await bd.transaccion(["pistas", "audio", "caratulas"], "readwrite", tx => {
      tx.objectStore("audio").put(archivo, id);
      if (portada) tx.objectStore("caratulas").put(portada, caratula.id);
      tx.objectStore("pistas").put(pista);
    });
    this.#pistas.set(id, pista);
    if (previa?.disponible) resumen.actualizadas++; else resumen.nuevas++;
  }

  /** Algunos archivos solo revelan su duración real al sonar. */
  corregirDuracion(id, segundos) {
    const p = this.#pistas.get(id);
    if (!p || !Number.isFinite(segundos) || Math.abs(p.duracion - segundos) < 1.5) return;
    p.duracion = segundos;
    bd.guardar("pistas", p).catch(() => {});
  }

  // --- Eliminar ---

  async eliminar(ids) {
    const protegidos = this.protegidos();
    await bd.transaccion(["pistas", "audio"], "readwrite", tx => {
      for (const id of ids) {
        tx.objectStore("audio").delete(id);
        const p = this.#pistas.get(id);
        if (!p) continue;
        if (protegidos.has(id)) tx.objectStore("pistas").put({ ...p, disponible: false });
        else tx.objectStore("pistas").delete(id);
      }
    });
    for (const id of ids) {
      const p = this.#pistas.get(id);
      if (!p) continue;
      if (protegidos.has(id)) this.#pistas.set(id, { ...p, disponible: false }); else this.#pistas.delete(id);
    }
    this.#publicar();
    await this.#limpiarCaratulas();
  }

  async #limpiarCaratulas() {
    const usadas = new Set([...this.#pistas.values()].map(p => p.caratula));
    const sobran = (await bd.claves("caratulas")).filter(id => !usadas.has(id));
    if (sobran.length) await bd.transaccion("caratulas", "readwrite", tx => { sobran.forEach(id => tx.objectStore("caratulas").delete(id)); });
  }

  /** Al restaurar una copia: recuerda canciones cuyo archivo todavía no se ha importado. */
  async recordar(fichas) {
    const faltan = fichas.filter(f => f?.id && f.titulo && !this.#pistas.has(f.id)).map(f => ({
      id: String(f.id), titulo: String(f.titulo), artista: f.artista ? String(f.artista) : undefined,
      duracion: Number(f.duracion) || 0, carpeta: "", archivo: "", tamano: 0, agregada: Date.now(), disponible: false,
    }));
    if (!faltan.length) return;
    await bd.transaccion("pistas", "readwrite", tx => { faltan.forEach(p => tx.objectStore("pistas").put(p)); });
    faltan.forEach(p => this.#pistas.set(p.id, p));
    this.#publicar();
  }
}

export const biblioteca = new Biblioteca();

/** Espacio que Safari todavía concede a la app, o null si no lo informa. */
export async function espacioLibre() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota ? quota - usage : null;
  } catch { return null; }
}

/** Comprueba que Safari puede abrir el archivo y obtiene su duración. */
function medir(blob) {
  return new Promise((resolver, rechazar) => {
    const audio = new Audio(), url = URL.createObjectURL(blob);
    const terminar = (accion, valor) => {
      clearTimeout(limite);
      audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      accion(valor);
    };
    // Sin respuesta no significa archivo malo: se acepta y la duración se corrige al sonar.
    const limite = setTimeout(() => terminar(resolver, 0), 12000);
    audio.onloadedmetadata = () => terminar(resolver, Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => terminar(rechazar, { motivo: "Dañado, o en un formato que Safari no reproduce" });
    audio.preload = "metadata";
    audio.src = url;
    audio.load();
  });
}

/** Reduce la carátula. Las canciones de un mismo disco comparten imagen. */
async function prepararCaratula(imagen) {
  try {
    const id = await sha(await imagen.arrayBuffer());
    const guardada = bd.desempaquetar(await bd.leer("caratulas", id));
    if (guardada) return { id, blob: guardada };
    const url = URL.createObjectURL(imagen);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const lado = Math.min(600, Math.max(img.naturalWidth, img.naturalHeight));
      const escala = lado / Math.max(img.naturalWidth, img.naturalHeight);
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(img.naturalWidth * escala);
      lienzo.height = Math.round(img.naturalHeight * escala);
      lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
      const blob = await new Promise(r => lienzo.toBlob(r, "image/jpeg", 0.85));
      return blob ? { id, blob } : null;
    } finally { URL.revokeObjectURL(url); }
  } catch { return null; } // Una portada ilegible no impide importar la canción.
}
