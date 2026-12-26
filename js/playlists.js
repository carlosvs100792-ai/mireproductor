/** Playlists: guardan identificadores de canciones, no archivos. */
import * as bd from "./bd.js";
import { Emisor, nuevoId } from "./util.js";

class Playlists extends Emisor {
  lista = [];

  async cargar() {
    this.lista = (await bd.leerTodo("playlists")).sort((a, b) => b.creada - a.creada);
    this.emitir();
  }
  get(id) { return this.lista.find(p => p.id === id); }
  get usadas() { return new Set(this.lista.flatMap(p => p.pistas)); }

  async crear(nombre, pistas = []) {
    const nueva = { id: nuevoId(), nombre: limpiar(nombre), pistas: [...new Set(pistas)], creada: Date.now() };
    await bd.guardar("playlists", nueva);
    this.lista.unshift(nueva);
    this.emitir();
    return nueva;
  }
  renombrar(id, nombre) { return this.#cambiar(id, p => { p.nombre = limpiar(nombre); }); }
  quitar(id, pista) { return this.#cambiar(id, p => { p.pistas = p.pistas.filter(x => x !== pista); }); }
  mover(id, desde, hasta) { return this.#cambiar(id, p => { p.pistas.splice(hasta, 0, ...p.pistas.splice(desde, 1)); }); }

  /** Añade solo las que faltan y devuelve cuántas añadió. */
  async anadir(id, pistas) {
    const presentes = new Set(this.get(id).pistas), nuevas = [...new Set(pistas)].filter(x => !presentes.has(x));
    if (nuevas.length) await this.#cambiar(id, p => { p.pistas.push(...nuevas); });
    return nuevas.length;
  }
  async eliminar(id) {
    await bd.borrar("playlists", id);
    this.lista = this.lista.filter(p => p.id !== id);
    this.emitir();
  }

  /** Primero se guarda y después se muestra: la pantalla nunca enseña algo que se perdería. */
  async #cambiar(id, cambio) {
    const posicion = this.lista.findIndex(p => p.id === id);
    if (posicion < 0) return;
    const copia = structuredClone(this.lista[posicion]);
    cambio(copia);
    await bd.guardar("playlists", copia);
    this.lista[posicion] = copia;
    this.emitir();
  }

  // --- Copia de seguridad ---

  /** @param {(id: string) => object} ficha datos de una canción, para reconocerla al restaurar. */
  exportar(ficha) {
    const canciones = [...this.usadas].map(ficha).filter(Boolean)
      .map(({ id, titulo, artista, duracion }) => ({ id, titulo, artista, duracion }));
    return JSON.stringify({ app: "MiReproductor", version: 1, fecha: new Date().toISOString(), playlists: this.lista, canciones }, null, 1);
  }
  /** Devuelve cuántas playlists restauró y las fichas de sus canciones. */
  async restaurar(texto) {
    let copia;
    try { copia = JSON.parse(texto); } catch {}
    if (copia?.app !== "MiReproductor" || !Array.isArray(copia.playlists)) throw new Error("Ese archivo no es una copia de MiReproductor.");
    const validas = copia.playlists.filter(p => p?.id && Array.isArray(p.pistas)).map(p => ({
      id: String(p.id), nombre: limpiar(String(p.nombre ?? "")), pistas: [...new Set(p.pistas.map(String))], creada: Number(p.creada) || Date.now(),
    }));
    await bd.transaccion("playlists", "readwrite", tx => { validas.forEach(p => tx.objectStore("playlists").put(p)); });
    await this.cargar();
    return { cantidad: validas.length, canciones: Array.isArray(copia.canciones) ? copia.canciones : [] };
  }
}

const limpiar = nombre => nombre.trim().slice(0, 100) || "Playlist sin nombre";
export const playlists = new Playlists();
