/**
 * Reproductor. Tres reglas de Safari en iPhone explican casi todo este archivo:
 *
 * 1. Con la pantalla bloqueada solo puede sonar el elemento <audio> que ya estaba sonando.
 *    Por eso hay uno solo y se le cambia el archivo.
 * 2. Si una canción llega a su final natural, iOS cierra el audio de la app y no deja abrirlo
 *    otra vez hasta que se desbloquea. Por eso el elemento está siempre en bucle: la canción
 *    nunca "termina", vuelve a 0:00, y ese salto es la señal para poner la siguiente.
 * 3. En silencio, iOS congela la página enseguida. Por eso la canción siguiente se prepara de
 *    antemano y el cambio se hace en el mismo instante, sin esperar a leer nada.
 */
import * as bd from "./bd.js";
import { biblioteca } from "./biblioteca.js";
import { incrustada } from "./caratulas.js";
import { artistaDe } from "./catalogo.js";
import { Cola } from "./cola.js";
import { Emisor } from "./util.js";

// 0,1 s de silencio. Sonar dentro del toque del usuario autoriza al elemento para siempre.
const SILENCIO = (() => {
  const n = 800, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer);
  const texto = (p, t) => { for (let i = 0; i < t.length; i++) b[p + i] = t.charCodeAt(i); };
  texto(0, "RIFF"); v.setUint32(4, 36 + n, true); texto(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  texto(36, "data"); v.setUint32(40, n, true);
  return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
})();

class Reproductor extends Emisor {
  cola = new Cola();
  audio = Object.assign(document.createElement("audio"), { loop: true, preload: "auto" });
  mensaje = new Emisor();
  /** Intención del usuario. `sonando` es lo que ocurre de verdad. */
  #quiere = false;
  #cargada = null;     // id de la canción puesta en el elemento
  #url = null;
  #preparada = null;   // { id, url, caratula } de la siguiente
  #turno = 0;          // descarta cargas que quedaron atrás
  #autorizado = false;
  #segundoInicial = 0;
  #ultimo = 0;         // última posición vista, para detectar el salto del bucle
  #saltoPropio = false;
  #reparando = false;
  #guardadoEn = 0;

  constructor() {
    super();
    const a = this.audio;
    a.setAttribute("playsinline", "");
    try { navigator.audioSession.type = "playback"; } catch {} // Suena con el interruptor de silencio puesto.
    a.addEventListener("playing", () => { this.#registrarMandos(); this.emitir(); });
    for (const evento of ["play", "pause"]) a.addEventListener(evento, () => { this.#estadoSistema(); this.emitir(); });
    a.addEventListener("pause", () => this.guardar());
    a.addEventListener("seeking", () => this.#mirarVuelta());
    a.addEventListener("seeked", () => { this.#saltoPropio = false; this.#ultimo = a.currentTime; this.#posicion(); });
    a.addEventListener("timeupdate", () => this.#mirarVuelta());
    a.addEventListener("ended", () => this.#alTerminar()); // Solo si el navegador ignora el bucle.
    a.addEventListener("error", () => this.#alFallar());
    a.addEventListener("durationchange", () => { if (this.#cargada) biblioteca.corregirDuracion(this.#cargada, a.duration); this.#posicion(); });
    biblioteca.escuchar(motivo => { if (motivo !== "avance") this.#alCambiarBiblioteca(); });
    document.addEventListener("visibilitychange", () => document.hidden ? this.#apuntar() : this.#revivir());
    addEventListener("pagehide", () => { this.#saliendo = true; this.#apuntar(); });
    addEventListener("pageshow", () => { this.#saliendo = false; });
  }

  get pista() { return this.cola.actual ? biblioteca.pista(this.cola.actual.pista) : undefined; }
  get sonando() { return this.#quiere && !this.audio.paused; }
  get tiempo() { return this.#cargada ? this.audio.currentTime : this.#segundoInicial; }
  get duracion() { const d = this.audio.duration; return this.#cargada && Number.isFinite(d) ? d : this.pista?.duracion ?? 0; }

  // --- Empezar ---

  /** Reproduce una lista. `elegida` es la canción tocada, o nada para empezar por el principio. */
  reproducir(pistas, { elegida, aleatorio = this.cola.aleatorio } = {}) {
    const validas = pistas.filter(p => p.disponible);
    if (!validas.length) return;
    this.#autorizar();
    const desde = elegida ? validas.findIndex(p => p.id === elegida.id) : -1;
    this.cola.iniciar(validas.map(p => p.id), desde >= 0 ? desde : null, aleatorio);
    this.#ponerActual();
  }

  /** Safari exige que el primer sonido empiece dentro de un toque, antes de leer la base de datos. */
  #autorizar() {
    if (this.#autorizado) return;
    this.#autorizado = true;
    if (this.#cargada) return;
    this.audio.src = SILENCIO;
    this.audio.play().catch(() => {});
  }

  // --- Controles ---

  alternar() { if (this.sonando) this.pausar(); else this.reanudar(); }

  reanudar() {
    if (!this.cola.actual) return this.reproducir(biblioteca.catalogo.canciones);
    this.#autorizar();
    if (!this.#cargada) return this.#ponerActual(this.#segundoInicial);
    this.#quiere = true;
    this.#sonar();
  }
  pausar() {
    this.#quiere = false;
    this.audio.pause();
    this.emitir();
  }
  siguiente() {
    if (!this.cola.actual) return this.reanudar();
    this.#autorizar();
    this.cola.siguiente();
    this.#ponerActual();
  }
  /** Con más de 3 segundos de canción, vuelve a empezarla; si no, va a la anterior. */
  anterior() {
    if (!this.cola.actual) return;
    if (this.tiempo > 3) return this.buscar(0);
    this.#autorizar();
    this.cola.anterior();
    this.#ponerActual();
  }
  buscar(segundos) {
    const destino = Math.min(Math.max(0, segundos), Math.max(0, this.duracion - 0.3));
    if (!this.#cargada) { this.#segundoInicial = destino; return this.emitir(); }
    this.#saltoPropio = true;
    this.audio.currentTime = destino;
    this.#ultimo = destino;
    this.emitir();
  }
  alternarAleatorio() { this.#cambiarCola(c => c.fijarAleatorio(!c.aleatorio)); }
  cambiarRepetir() { this.#cambiarCola(c => { c.repetir = { no: "todas", todas: "una", una: "no" }[c.repetir]; }); }

  // --- Cola ---

  despues(pistas) { this.#cambiarCola(c => c.insertarDespues(pistas.filter(p => p.disponible).map(p => p.id))); }
  encolar(pistas) { this.#cambiarCola(c => c.anadir(pistas.filter(p => p.disponible).map(p => p.id))); }
  quitarDeCola(id) { this.#cambiarCola(c => c.quitar(id)); }
  moverEnCola(desde, hasta) { this.#cambiarCola(c => c.mover(desde, hasta)); }
  vaciarCola() { this.#cambiarCola(c => c.vaciar()); }
  saltar(id) { this.#autorizar(); this.cola.saltar(id); this.#ponerActual(); }

  #cambiarCola(cambio) {
    cambio(this.cola);
    this.#preparar();
    this.guardar();
    this.emitir();
  }

  // --- Cambio de canción ---

  /** Pone la canción actual leyéndola de la base de datos. */
  async #ponerActual(segundo = 0) {
    const turno = ++this.#turno, id = this.cola.actual.pista;
    this.#quiere = true;
    this.#segundoInicial = segundo;
    if (this.#preparada?.id === id) return this.#poner(this.#preparada, segundo);
    // Mientras se lee la nueva, la anterior calla pero el elemento sigue siendo el mismo.
    if (this.#cargada) this.audio.pause();
    this.#cargada = null;
    this.emitir();
    const lista = await this.#leer(id);
    if (turno !== this.#turno) { if (lista) URL.revokeObjectURL(lista.url); return; }
    if (!lista) return this.#saltarIlegible(id);
    this.#poner(lista, segundo);
  }

  async #leer(id) {
    try {
      const blob = await biblioteca.audio(id);
      if (!blob) return null;
      return { id, url: URL.createObjectURL(blob), caratula: await incrustada(biblioteca.pista(id)?.caratula) };
    } catch { return null; }
  }

  /** Cambia el archivo y suena en el mismo instante. No debe esperar a nada. */
  #poner(lista, segundo = 0) {
    const a = this.audio, anterior = this.#url;
    if (this.#preparada === lista) this.#preparada = null;
    a.pause();
    this.#cargada = lista.id;
    this.#url = lista.url;
    this.#caratula = lista.caratula;
    this.#ultimo = 0;
    this.#saltoPropio = false;
    a.src = lista.url;
    if (segundo > 0) {
      const turno = this.#turno;
      a.addEventListener("loadedmetadata", () => { if (turno === this.#turno) this.buscar(segundo); }, { once: true });
    }
    if (this.#quiere) this.#sonar();
    if (anterior && anterior !== lista.url) setTimeout(() => URL.revokeObjectURL(anterior), 5000);
    this.#ficha();
    this.emitir();
    this.guardar();
    this.#preparar();
  }

  /** Deja lista la canción que seguirá. */
  async #preparar() {
    const proxima = this.cola.elementos[this.cola.proxima]?.pista;
    if (this.#preparada && this.#preparada.id !== proxima) {
      URL.revokeObjectURL(this.#preparada.url);
      this.#preparada = null;
    }
    if (!proxima || proxima === this.#cargada || this.#preparada) return;
    const lista = await this.#leer(proxima);
    const sigue = this.cola.elementos[this.cola.proxima]?.pista === proxima && !this.#preparada && this.#cargada !== proxima;
    if (lista && sigue) this.#preparada = lista; else if (lista) URL.revokeObjectURL(lista.url);
  }

  #sonar() {
    const turno = this.#turno;
    this.audio.play().catch(error => {
      if (turno !== this.#turno || error.name === "AbortError") return;
      this.#quiere = false;
      this.emitir();
      if (error.name === "NotAllowedError") this.mensaje.emitir("Toca reproducir para continuar.");
    });
  }

  /** Detecta que el bucle volvió a 0:00, es decir, que la canción terminó. */
  #mirarVuelta() {
    const a = this.audio, ahora = a.currentTime, antes = this.#ultimo;
    this.#ultimo = ahora;
    if (this.#saltoPropio || !this.#cargada || !this.#quiere) return;
    const minimo = Math.min(2, (a.duration || 4) / 2);
    if (ahora < 1.5 && antes - ahora > minimo) return this.#alTerminar();
    if (Date.now() - this.#guardadoEn > 15000) this.guardar();
  }

  #alTerminar() {
    const { cola } = this;
    if (cola.repetir === "una" || (cola.repetir === "todas" && cola.elementos.length === 1)) {
      if (this.audio.paused) this.#sonar();
      return this.#posicion(); // El propio bucle la repite.
    }
    if (cola.proxima < 0) {
      // Fin de la lista: vuelve a la primera y queda en pausa.
      this.pausar();
      cola.indice = 0;
      this.#soltar();
      return this.emitir();
    }
    cola.indice = cola.proxima;
    this.#ponerActual();
  }

  /** Quita el archivo del elemento; se volverá a poner al pulsar reproducir. */
  #soltar() {
    ++this.#turno;
    this.#cargada = null;
    this.#segundoInicial = 0;
    this.#ficha();
    this.guardar();
  }

  // --- Fallos ---

  /** iOS a veces invalida un archivo tras mucho tiempo en segundo plano: se vuelve a leer una vez. */
  async #alFallar() {
    if (!this.#cargada) return;
    const id = this.#cargada, segundo = this.#ultimo;
    if (this.#reparando === id) { this.#reparando = false; return this.#saltarIlegible(id); }
    this.#reparando = id;
    const turno = ++this.#turno, lista = await this.#leer(id);
    if (turno !== this.#turno) return;
    if (!lista) return this.#saltarIlegible(id);
    this.audio.addEventListener("playing", () => { this.#reparando = false; }, { once: true });
    this.#poner(lista, segundo);
  }

  #fallosSeguidos = 0;
  #saltarIlegible(id) {
    const titulo = biblioteca.pista(id)?.titulo ?? "una canción";
    if (++this.#fallosSeguidos >= this.cola.elementos.length || this.#fallosSeguidos > 20) {
      this.#fallosSeguidos = 0;
      this.pausar();
      this.#soltar();
      this.mensaje.emitir("No se pudo abrir la música. Vuelve a importarla.");
      return this.emitir();
    }
    this.mensaje.emitir(`No se pudo abrir «${titulo}». Suena la siguiente.`);
    this.audio.addEventListener("playing", () => { this.#fallosSeguidos = 0; }, { once: true });
    this.cola.siguiente();
    this.#ponerActual();
  }

  /** Al volver a la app: si dice que suena pero no avanza, se reinicia en el mismo punto. */
  #revivir() {
    this.emitir();
    if (!this.sonando) return;
    const punto = this.audio.currentTime;
    setTimeout(() => {
      if (this.sonando && !document.hidden && this.audio.currentTime === punto && !this.audio.seeking) this.#alFallar();
    }, 1500);
  }

  #alCambiarBiblioteca() {
    if (!this.cola.actual) return;
    const perdida = this.cola.conservar(id => biblioteca.pista(id)?.disponible);
    if (perdida) {
      if (this.#cargada) this.pausar();
      this.#soltar();
    }
    this.#preparar();
    this.emitir();
  }

  // --- Pantalla de bloqueo y Centro de control ---

  #caratula = null;

  /** iOS ignora los mandos registrados antes de que haya sonido, así que se registran al sonar. */
  #registrarMandos() {
    const s = navigator.mediaSession;
    if (!s) return;
    const mandos = {
      play: () => this.reanudar(), pause: () => this.pausar(),
      previoustrack: () => this.anterior(), nexttrack: () => this.siguiente(),
      seekto: d => this.buscar(d.seekTime),
      // Sin anularlos, iOS muestra "10 segundos" en lugar de anterior y siguiente.
      seekbackward: null, seekforward: null,
    };
    for (const [nombre, accion] of Object.entries(mandos)) { try { s.setActionHandler(nombre, accion); } catch {} }
    this.#estadoSistema();
    this.#posicion();
  }
  #ficha() {
    if (!("mediaSession" in navigator)) return;
    const p = this.pista;
    navigator.mediaSession.metadata = p ? new MediaMetadata({
      title: p.titulo, artist: artistaDe(p), album: p.album ?? "",
      artwork: this.#caratula ? [{ src: this.#caratula, sizes: "600x600", type: "image/jpeg" }] : [{ src: new URL("iconos/icono-512.png", document.baseURI).href, sizes: "512x512", type: "image/png" }],
    }) : null;
  }
  #estadoSistema() {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = !this.#cargada ? "none" : this.audio.paused ? "paused" : "playing";
  }
  #posicion() {
    const { duration, currentTime } = this.audio;
    if (!this.#cargada || !Number.isFinite(duration) || !duration) return;
    try { navigator.mediaSession.setPositionState({ duration, position: Math.min(currentTime, duration), playbackRate: 1 }); } catch {}
  }

  // --- Recordar entre sesiones ---

  guardar() {
    this.#guardadoEn = Date.now();
    if (!this.#listo || this.#saliendo) return;
    bd.guardar("ajustes", { cola: this.cola.exportar(), segundo: this.tiempo }, "reproduccion").catch(() => {});
  }
  /** Al salir no hay tiempo de escribir en la base de datos: se anota solo la posición, al instante. */
  #apuntar() {
    if (!this.#listo) return;
    try { localStorage.setItem("posicion", JSON.stringify({ pista: this.cola.actual?.pista, segundo: this.tiempo })); } catch {}
  }
  #saliendo = false;
  #listo = false;
  async restaurar() {
    try {
      const estado = await Promise.race([bd.leer("ajustes", "reproduccion"), new Promise(r => setTimeout(r, 4000))]);
      if (estado && !this.cola.actual) {
        this.cola.importar(estado.cola);
        const perdida = this.cola.conservar(id => biblioteca.pista(id)?.disponible);
        this.#segundoInicial = perdida ? 0 : estado.segundo || 0;
        const nota = JSON.parse(localStorage.getItem("posicion") ?? "null");
        if (!perdida && nota?.pista && nota.pista === this.cola.actual?.pista) this.#segundoInicial = nota.segundo || 0;
      }
    } catch {}
    this.#listo = true;
    this.emitir();
  }
}

export const reproductor = new Reproductor();
