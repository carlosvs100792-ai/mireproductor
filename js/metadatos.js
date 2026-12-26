/**
 * Lee título, artista, álbum y carátula de MP3, M4A, FLAC, WAV y OGG, sin librerías.
 * También localiza dónde empieza y termina el sonido, para identificar la canción por él:
 * así, editar las etiquetas en el PC no la convierte en otra canción.
 */
import { partir, sha } from "./util.js";

const MAX_ETIQUETA = 40 * 1024 * 1024;

async function bytes(blob, inicio, fin) {
  return new Uint8Array(await blob.slice(Math.max(0, inicio), Math.min(blob.size, fin)).arrayBuffer());
}
const u32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
const u32le = (b, p) => ((b[p + 3] << 24) | (b[p + 2] << 16) | (b[p + 1] << 8) | b[p]) >>> 0;
const siete = (b, p) => (b[p] & 127) << 21 | (b[p + 1] & 127) << 14 | (b[p + 2] & 127) << 7 | (b[p + 3] & 127);
const ascii = (b, p, n) => String.fromCharCode(...b.subarray(p, p + n));
const latin = new TextDecoder("windows-1252"), utf8 = new TextDecoder("utf-8");
const limpiar = t => t?.replace(/[\u0000-\u001f]+/g, " ").trim() || undefined;
const numero = t => { const n = parseInt(t, 10); return n > 0 ? n : undefined; };

/** @returns {{titulo, artista, album, artistaAlbum, numero, disco, imagen: Blob, inicio, fin}} */
export async function leerEtiquetas(blob, nombre) {
  let datos = {};
  try {
    const b = await bytes(blob, 0, 12);
    if (ascii(b, 0, 3) === "ID3") {
      datos = await id3v2(blob, b);
      // Algunos FLAC llevan una etiqueta ID3 delante.
      if (ascii(await bytes(blob, datos.inicio, datos.inicio + 4), 0, 4) === "fLaC") datos = { ...datos, ...await flac(blob, datos.inicio) };
    } else if (ascii(b, 0, 4) === "fLaC") datos = await flac(blob, 0);
    else if (ascii(b, 4, 4) === "ftyp") datos = await mp4(blob);
    else if (ascii(b, 0, 4) === "RIFF") datos = await wav(blob);
    else if (ascii(b, 0, 4) === "OggS") datos = await ogg(blob);
  } catch { /* Etiquetas dañadas: se sigue con el nombre del archivo. */ }

  datos.inicio ??= 0;
  datos.fin ??= blob.size;
  const cola = await bytes(blob, blob.size - 128, blob.size);
  if (cola.length === 128 && ascii(cola, 0, 3) === "TAG") {
    const campo = (p, n) => limpiar(latin.decode(cola.subarray(p, p + n)).split("\0")[0]);
    datos.titulo ??= campo(3, 30);
    datos.artista ??= campo(33, 30);
    datos.album ??= campo(63, 30);
    if (cola[125] === 0 && cola[126]) datos.numero ??= cola[126];
    datos.fin = Math.min(datos.fin, blob.size - 128);
  }
  if (!datos.titulo) {
    const deNombre = interpretarNombre(partir(nombre)[0]);
    datos.titulo = deNombre.titulo;
    datos.artista ??= deNombre.artista;
  }
  return datos;
}

/** Identidad de la canción: tamaño del sonido y tres muestras de él. */
export async function huella(blob, inicio, fin) {
  if (!(fin > inicio)) [inicio, fin] = [0, blob.size];
  const M = 65536, largo = fin - inicio;
  const puntos = [...new Set([inicio, inicio + Math.floor(largo / 2), Math.max(inicio, fin - M)])];
  const partes = [new TextEncoder().encode(`${largo}|`)];
  for (const p of puntos) partes.push(await bytes(blob, p, Math.min(p + M, fin)));
  return sha(await new Blob(partes).arrayBuffer());
}

/** "03 - Artista - Título" -> { titulo, artista }. Respeta títulos como "7 vidas". */
export function interpretarNombre(nombre) {
  let texto = nombre.replaceAll("_", " ").trim();
  texto = texto.replace(/^(\d{1,3}\s*[.-]\s+|0\d\s+)(?=\S)/, "");
  const [artista, ...resto] = texto.split(" - ");
  if (resto.length && artista.trim() && resto.join("").trim()) return { titulo: resto.join(" - ").trim(), artista: artista.trim() };
  return { titulo: texto || nombre };
}

// --- MP3 (ID3v2.2, 2.3 y 2.4) ---

function quitarSincronia(b) {
  const salida = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    salida[n++] = b[i];
    if (b[i] === 0xff && b[i + 1] === 0) i++;
  }
  return salida.subarray(0, n);
}

function textoId3(b) {
  const cuerpo = b.subarray(1);
  let t;
  if (b[0] === 1) t = new TextDecoder(cuerpo[0] === 0xfe ? "utf-16be" : "utf-16le").decode(cuerpo);
  else if (b[0] === 2) t = new TextDecoder("utf-16be").decode(cuerpo);
  else if (b[0] === 3) t = utf8.decode(cuerpo);
  else t = latin.decode(cuerpo);
  // Varios valores vienen separados por un carácter nulo.
  return limpiar(t.split("\0").map(x => x.replace(/^\ufeff/, "").trim()).filter(Boolean).join(", "));
}

function imagenId3(b, corta) {
  const dosBytes = b[0] === 1 || b[0] === 2;
  let p = 1, tipo = "image/jpeg";
  if (corta) { if (ascii(b, 1, 3) === "PNG") tipo = "image/png"; p = 4; }
  else { const fin = b.indexOf(0, 1); if (fin < 0) return; tipo = ascii(b, 1, fin - 1) || tipo; p = fin + 1; }
  const clase = b[p++];
  if (dosBytes) { while (p + 1 < b.length && (b[p] || b[p + 1])) p += 2; p += 2; }
  else { while (p < b.length && b[p]) p++; p++; }
  if (p < b.length) return { clase, imagen: new Blob([b.slice(p)], { type: tipo.includes("/") ? tipo : "image/jpeg" }) };
}

async function id3v2(blob, cabecera) {
  const version = cabecera[3], largo = siete(cabecera, 6);
  const datos = { inicio: 10 + largo + (cabecera[5] & 0x10 ? 10 : 0) };
  if (version < 2 || version > 4 || largo > MAX_ETIQUETA) return datos;
  let b = await bytes(blob, 10, 10 + largo);
  if (cabecera[5] & 0x80 && version < 4) b = quitarSincronia(b);
  let p = 0;
  if (cabecera[5] & 0x40 && version > 2) p = version === 4 ? siete(b, 0) : u32(b, 0) + 4;

  const corta = version === 2, cab = corta ? 6 : 10;
  const campos = { TIT2: "titulo", TT2: "titulo", TPE1: "artista", TP1: "artista", TALB: "album", TAL: "album", TPE2: "artistaAlbum", TP2: "artistaAlbum" };
  while (p + cab < b.length && b[p]) {
    const id = ascii(b, p, corta ? 3 : 4);
    const n = corta ? b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5] : version === 4 ? siete(b, p + 4) : u32(b, p + 4);
    const marcas = corta ? 0 : b[p + 9];
    p += cab;
    if (!/^[A-Z0-9]+$/.test(id) || n <= 0 || p + n > b.length) break;
    let cuadro = b.subarray(p, p + n);
    p += n;
    if (version === 4) {
      if (marcas & 0x0c) continue;                 // comprimido o cifrado
      if (marcas & 1) cuadro = cuadro.subarray(4); // indicador de longitud
      if (marcas & 2) cuadro = quitarSincronia(cuadro);
    } else if (marcas & 0xc0) continue;
    if (campos[id]) datos[campos[id]] ??= textoId3(cuadro);
    else if (id === "TRCK" || id === "TRK") datos.numero ??= numero(textoId3(cuadro));
    else if (id === "TPOS" || id === "TPA") datos.disco ??= numero(textoId3(cuadro));
    else if (id === "APIC" || id === "PIC") {
      const foto = imagenId3(cuadro, corta);
      if (foto && (!datos.imagen || foto.clase === 3)) datos.imagen = foto.imagen; // 3 = portada
    }
  }
  return datos;
}

// --- FLAC y OGG (comentarios Vorbis) ---

function vorbis(b, p, datos) {
  p += 4 + u32le(b, p);
  const cantidad = Math.min(u32le(b, p), 2000);
  p += 4;
  const campos = { TITLE: "titulo", ARTIST: "artista", ALBUM: "album", ALBUMARTIST: "artistaAlbum", "ALBUM ARTIST": "artistaAlbum" };
  for (let i = 0; i < cantidad && p + 4 <= b.length; i++) {
    const n = u32le(b, p);
    p += 4;
    if (p + n > b.length) break;
    const texto = utf8.decode(b.subarray(p, p + n)), igual = texto.indexOf("=");
    p += n;
    const clave = texto.slice(0, igual).toUpperCase(), valor = texto.slice(igual + 1);
    if (campos[clave]) datos[campos[clave]] ??= limpiar(valor);
    else if (clave === "TRACKNUMBER") datos.numero ??= numero(valor);
    else if (clave === "DISCNUMBER") datos.disco ??= numero(valor);
    else if (clave === "METADATA_BLOCK_PICTURE") {
      try { datos.imagen ??= imagenFlac(Uint8Array.from(atob(valor), c => c.charCodeAt(0)))?.imagen; } catch {}
    }
  }
}

function imagenFlac(b) {
  const clase = u32(b, 0);
  let p = 4;
  const tipo = ascii(b, p + 4, Math.min(u32(b, p), 100));
  p += 4 + u32(b, p);
  p += 4 + u32(b, p) + 16;
  const n = u32(b, p);
  p += 4;
  if (n && p + n <= b.length) return { clase, imagen: new Blob([b.slice(p, p + n)], { type: tipo }) };
}

async function flac(blob, inicio) {
  const datos = {};
  let p = inicio + 4;
  for (let i = 0; i < 200; i++) {
    const c = await bytes(blob, p, p + 4);
    if (c.length < 4) break;
    const n = c[1] << 16 | c[2] << 8 | c[3], tipo = c[0] & 127;
    p += 4;
    if (tipo === 4) vorbis(await bytes(blob, p, p + n), 0, datos);
    else if (tipo === 6) {
      const foto = imagenFlac(await bytes(blob, p, p + n));
      if (foto && (!datos.imagen || foto.clase === 3)) datos.imagen = foto.imagen;
    }
    p += n;
    if (c[0] & 128) break;
  }
  datos.inicio = p;
  return datos;
}

async function ogg(blob) {
  // Une los fragmentos de las primeras páginas y busca el bloque de comentarios.
  const b = await bytes(blob, 0, 2 * 1024 * 1024), trozos = [], datos = {};
  for (let p = 0; p + 27 < b.length && ascii(b, p, 4) === "OggS";) {
    const segmentos = b[p + 26];
    let largo = 0;
    for (let i = 0; i < segmentos; i++) largo += b[p + 27 + i];
    p += 27 + segmentos;
    trozos.push(b.subarray(p, p + largo));
    p += largo;
  }
  const todo = new Uint8Array(await new Blob(trozos).arrayBuffer());
  for (let p = 0; p < Math.min(todo.length - 8, 200000); p++) {
    if (todo[p] === 3 && ascii(todo, p + 1, 6) === "vorbis") { vorbis(todo, p + 7, datos); break; }
    if (todo[p] === 79 && ascii(todo, p, 8) === "OpusTags") { vorbis(todo, p + 8, datos); break; }
  }
  return datos;
}

// --- M4A ---

async function mp4(blob) {
  const datos = {};
  let mayor = 0;
  for (let p = 0, i = 0; p + 8 <= blob.size && i < 1000; i++) {
    const c = await bytes(blob, p, p + 16);
    let n = u32(c, 0), cab = 8;
    const tipo = ascii(c, 4, 4);
    if (n === 1) { n = u32(c, 8) * 2 ** 32 + u32(c, 12); cab = 16; }
    else if (n === 0) n = blob.size - p;
    if (n < cab) break;
    if (tipo === "mdat" && n > mayor) { mayor = n; datos.inicio = p + cab; datos.fin = p + n; }
    if (tipo === "moov" && n <= MAX_ETIQUETA) {
      const lista = buscarAtomo(await bytes(blob, p + cab, p + n), ["udta", "meta", "ilst"]);
      if (lista) etiquetasMp4(lista, datos);
    }
    p += n;
  }
  return datos;
}

function* atomos(b) {
  for (let p = 0; p + 8 <= b.length;) {
    const n = u32(b, p);
    if (n < 8 || p + n > b.length) return;
    yield [latin.decode(b.subarray(p + 4, p + 8)), b.subarray(p + 8, p + n)];
    p += n;
  }
}
function buscarAtomo(b, [tipo, ...resto]) {
  for (const [nombre, cuerpo] of atomos(b)) {
    if (nombre !== tipo) continue;
    // "meta" suele llevar 4 bytes de versión antes de su contenido.
    const dentro = tipo === "meta" && ascii(cuerpo, 4, 4) !== "hdlr" ? cuerpo.subarray(4) : cuerpo;
    return resto.length ? buscarAtomo(dentro, resto) : dentro;
  }
}
function etiquetasMp4(lista, datos) {
  const campos = { "©nam": "titulo", "©ART": "artista", "©alb": "album", aART: "artistaAlbum" };
  for (const [nombre, cuerpo] of atomos(lista)) {
    const dato = buscarAtomo(cuerpo, ["data"]);
    if (!dato || dato.length <= 8) continue;
    const valor = dato.subarray(8);
    if (campos[nombre]) datos[campos[nombre]] ??= limpiar(utf8.decode(valor));
    else if (nombre === "trkn") datos.numero ??= (valor[2] << 8 | valor[3]) || undefined;
    else if (nombre === "disk") datos.disco ??= (valor[2] << 8 | valor[3]) || undefined;
    else if (nombre === "covr") datos.imagen ??= new Blob([valor.slice()], { type: valor[0] === 0x89 ? "image/png" : "image/jpeg" });
  }
}

// --- WAV ---

async function wav(blob) {
  const datos = {};
  for (let p = 12, i = 0; p + 8 <= blob.size && i < 200; i++) {
    const c = await bytes(blob, p, p + 12), tipo = ascii(c, 0, 4), n = u32le(c, 4);
    if (tipo === "data") { datos.inicio = p + 8; datos.fin = Math.min(blob.size, p + 8 + n); }
    else if (tipo === "LIST" && ascii(c, 8, 4) === "INFO" && n < 1e6) {
      const b = await bytes(blob, p + 12, p + 8 + n);
      const campos = { INAM: "titulo", IART: "artista", IPRD: "album" };
      for (let q = 0; q + 8 <= b.length;) {
        const largo = u32le(b, q + 4), campo = campos[ascii(b, q, 4)];
        if (campo) {
          const valor = b.subarray(q + 8, q + 8 + largo);
          let texto; try { texto = new TextDecoder("utf-8", { fatal: true }).decode(valor); } catch { texto = latin.decode(valor); }
          datos[campo] ??= limpiar(texto);
        }
        q += 8 + largo + (largo & 1);
      }
    }
    p += 8 + n + (n & 1);
  }
  return datos;
}
