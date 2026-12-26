/** Utilidades compartidas. */

/** Avisador mínimo: los módulos emiten y la interfaz escucha. */
export class Emisor {
  #oyentes = new Set();
  escuchar(funcion) { this.#oyentes.add(funcion); }
  /** Igual que `escuchar`, y devuelve una función para dejar de hacerlo. */
  escucharMientras(funcion) { this.#oyentes.add(funcion); return () => this.#oyentes.delete(funcion); }
  emitir(...datos) { for (const funcion of this.#oyentes) funcion(...datos); }
}

export const FORMATOS = {
  mp3: "audio/mpeg", m4a: "audio/mp4", m4b: "audio/mp4", aac: "audio/aac", flac: "audio/flac",
  wav: "audio/wav", aif: "audio/aiff", aiff: "audio/aiff", aifc: "audio/aiff", caf: "audio/x-caf",
  ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", // Safari los admite solo en versiones recientes
};
export const NO_COMPATIBLES = new Set(["wma", "ape", "wv", "dsf", "dff", "mka", "mpc", "tta", "m4p", "mid", "midi"]);
export const IMAGENES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
export const PORTADAS = new Set(["cover", "folder", "front", "portada", "caratula", "album"]);

export const nombreDe = ruta => ruta.slice(ruta.lastIndexOf("/") + 1);
export const carpetaDe = ruta => ruta.slice(0, Math.max(0, ruta.lastIndexOf("/")));
export function partir(nombre) {
  const punto = nombre.lastIndexOf(".");
  return punto > 0 ? [nombre.slice(0, punto), nombre.slice(punto + 1).toLowerCase()] : [nombre, ""];
}

/** 75 -> "1:15", 3675 -> "1:01:15" */
export function reloj(segundos) {
  if (!Number.isFinite(segundos) || segundos <= 0) return "0:00";
  const t = Math.floor(segundos), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
export function duracionLarga(segundos) {
  const m = Math.ceil(segundos / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}
export function tamano(bytes) {
  if (!Number.isFinite(bytes)) return "desconocido";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1).replace(".", ",")} GB`;
  return `${Math.max(bytes ? 1 : 0, Math.round(bytes / 1e6))} MB`;
}
export const canciones = n => n === 1 ? "1 canción" : `${n} canciones`;

/** Orden alfabético en español, con los números en orden natural. */
const comparador = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
export const comparar = (a, b) => comparador.compare(a, b);

/** Sin tildes ni mayúsculas, para buscar. */
export const normalizar = texto => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export async function sha(datos) {
  const resumen = new Uint8Array(await crypto.subtle.digest("SHA-256", datos));
  return Array.from(resumen.slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
}
export const nuevoId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
