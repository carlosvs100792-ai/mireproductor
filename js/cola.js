/**
 * Orden de reproducción: qué suena, qué sigue, aleatorio y repetición.
 * No sabe nada de audio ni de pantallas, para poder probarla por separado.
 */
let ultimoId = 0;
const elemento = pista => ({ id: ++ultimoId, pista });

function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}

export class Cola {
  elementos = [];
  indice = -1;
  aleatorio = false;
  repetir = "no"; // "no" | "todas" | "una"
  #orden = [];    // ids en el orden previo a mezclar

  get actual() { return this.elementos[this.indice]; }
  get siguientes() { return this.elementos.slice(this.indice + 1); }

  /** `desde`: posición elegida, o null para la primera (o una al azar). */
  iniciar(pistas, desde, aleatorio) {
    this.aleatorio = aleatorio;
    this.elementos = pistas.map(elemento);
    this.#orden = this.elementos.map(e => e.id);
    if (!pistas.length) { this.indice = -1; return; }
    this.indice = desde ?? (aleatorio ? Math.floor(Math.random() * pistas.length) : 0);
    if (aleatorio) this.#barajar();
  }

  fijarAleatorio(activo) {
    if (activo === this.aleatorio) return;
    this.aleatorio = activo;
    if (activo) {
      this.#orden = this.elementos.map(e => e.id);
      this.#barajar();
    } else {
      const sonando = this.actual, lugar = new Map(this.#orden.map((id, i) => [id, i]));
      this.elementos.sort((a, b) => lugar.get(a.id) - lugar.get(b.id));
      this.indice = this.elementos.indexOf(sonando);
    }
  }

  /** Deja la actual en primer lugar y mezcla el resto. */
  #barajar() {
    if (this.indice < 0) return;
    const [sonando] = this.elementos.splice(this.indice, 1);
    this.elementos = [sonando, ...mezclar(this.elementos)];
    this.indice = 0;
  }

  /** Posición que tocará cuando la actual acabe sola, o -1 si la lista termina. */
  get proxima() {
    if (this.indice < 0) return -1;
    if (this.repetir === "una") return this.indice;
    if (this.indice + 1 < this.elementos.length) return this.indice + 1;
    return this.repetir === "todas" ? 0 : -1;
  }

  /** Botón "siguiente": siempre avanza, y tras la última vuelve a la primera. */
  siguiente() { if (this.actual) this.indice = (this.indice + 1) % this.elementos.length; }
  anterior() {
    if (this.indice > 0) this.indice--;
    else if (this.repetir === "todas") this.indice = this.elementos.length - 1;
  }
  saltar(id) {
    const i = this.elementos.findIndex(e => e.id === id);
    if (i >= 0) this.indice = i;
  }

  insertarDespues(pistas) {
    if (!this.actual) return this.iniciar(pistas, 0, this.aleatorio);
    const nuevos = pistas.map(elemento);
    this.#orden.splice(this.#orden.indexOf(this.actual.id) + 1, 0, ...nuevos.map(e => e.id));
    this.elementos.splice(this.indice + 1, 0, ...nuevos);
  }
  anadir(pistas) {
    if (!this.actual) return this.iniciar(pistas, 0, this.aleatorio);
    const nuevos = pistas.map(elemento);
    this.elementos.push(...nuevos);
    this.#orden.push(...nuevos.map(e => e.id));
  }
  quitar(id) {
    const i = this.elementos.findIndex(e => e.id === id);
    if (i <= this.indice) return; // La que suena no se quita desde la cola.
    this.elementos.splice(i, 1);
    this.#orden = this.#orden.filter(x => x !== id);
  }
  vaciar() {
    const quedan = new Set(this.elementos.slice(0, this.indice + 1).map(e => e.id));
    this.elementos.length = this.indice + 1;
    this.#orden = this.#orden.filter(id => quedan.has(id));
  }
  /** Posiciones dentro de `siguientes`. */
  mover(desde, hasta) {
    const base = this.indice + 1;
    const [e] = this.elementos.splice(base + desde, 1);
    this.elementos.splice(base + hasta, 0, e);
    if (!this.aleatorio) this.#orden = this.elementos.map(x => x.id);
  }

  /** Retira lo que ya no se puede reproducir. Devuelve true si incluía la que sonaba. */
  conservar(esValida) {
    const sonando = this.actual;
    if (!sonando) return false;
    const antes = this.elementos.slice(0, this.indice).filter(e => esValida(e.pista)).length;
    this.elementos = this.elementos.filter(e => esValida(e.pista));
    const quedan = new Set(this.elementos.map(e => e.id));
    this.#orden = this.#orden.filter(id => quedan.has(id));
    this.indice = !this.elementos.length ? -1 : antes < this.elementos.length ? antes : 0;
    return !quedan.has(sonando.id);
  }

  // Guardado: los ids se rehacen al cargar, así que se guarda la posición original.
  exportar() {
    const lugar = new Map(this.#orden.map((id, i) => [id, i]));
    return { pistas: this.elementos.map(e => e.pista), lugares: this.elementos.map(e => lugar.get(e.id)),
             indice: this.indice, aleatorio: this.aleatorio, repetir: this.repetir };
  }
  importar(d) {
    this.elementos = d.pistas.map(elemento);
    this.#orden = this.elementos.map((e, i) => [d.lugares[i], e.id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    this.indice = Math.min(d.indice, this.elementos.length - 1);
    this.aleatorio = !!d.aleatorio;
    this.repetir = ["todas", "una"].includes(d.repetir) ? d.repetir : "no";
  }
}
