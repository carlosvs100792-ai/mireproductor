/** Biblioteca ordenada y lista para mostrar: canciones, álbumes, artistas y búsqueda. */
import { comparar, normalizar } from "./util.js";

export const artistaDe = pista => pista.artista ?? "Artista desconocido";

function enAlbum(a, b) {
  return (a.disco ?? 1) - (b.disco ?? 1) || (a.numero ?? 9999) - (b.numero ?? 9999) || comparar(a.titulo, b.titulo);
}

/**
 * Dos discos llamados "Grandes éxitos" no deben mezclarse, y un recopilatorio con varios
 * artistas no debe partirse. Se usa el artista del álbum; si falta, la carpeta; y si la
 * canción venía suelta, su propio artista.
 */
function claveAlbum(p) {
  if (!p.album) return null;
  const distintivo = p.artistaAlbum ? "a:" + p.artistaAlbum : p.carpeta ? "c:" + p.carpeta : "a:" + artistaDe(p);
  return normalizar(p.album) + "|" + normalizar(distintivo);
}

const primeraCaratula = pistas => pistas.find(p => p.caratula)?.caratula;

function agrupar(lista, clave) {
  const grupos = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (k === null) continue;
    if (grupos.has(k)) grupos.get(k).push(x); else grupos.set(k, [x]);
  }
  return grupos;
}

export class Catalogo {
  constructor(todas) {
    this.porId = new Map(todas.map(p => [p.id, p]));
    this.canciones = todas.filter(p => p.disponible).sort((a, b) => comparar(a.titulo, b.titulo));

    this.albumes = [...agrupar(this.canciones, claveAlbum)].map(([id, pistas]) => {
      const artistas = new Set(pistas.map(artistaDe));
      return {
        id, titulo: pistas[0].album,
        artista: pistas.find(p => p.artistaAlbum)?.artistaAlbum ?? (artistas.size === 1 ? [...artistas][0] : "Varios artistas"),
        caratula: primeraCaratula(pistas), pistas: pistas.sort(enAlbum),
        agregado: Math.max(...pistas.map(p => p.agregada)),
      };
    }).sort((a, b) => comparar(a.titulo, b.titulo));

    this.artistas = [...agrupar(this.canciones, artistaDe)].map(([nombre, pistas]) => ({
      id: nombre, nombre, caratula: primeraCaratula(pistas),
      pistas: pistas.sort((a, b) => comparar(a.album ?? "", b.album ?? "") || enAlbum(a, b)),
    })).sort((a, b) => comparar(a.nombre, b.nombre));

    this.recientes = [...this.albumes].sort((a, b) => b.agregado - a.agregado).slice(0, 12);
    this.indice = this.canciones.map(p => normalizar([p.titulo, p.artista, p.album, p.artistaAlbum].filter(Boolean).join(" ")));
  }

  pistas(ids) { return ids.map(id => this.porId.get(id)).filter(Boolean); }

  /** Deben aparecer todas las palabras, sin distinguir tildes ni mayúsculas. */
  buscar(texto) {
    const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
    if (!palabras.length) return { canciones: [], albumes: [], artistas: [] };
    const coincide = t => palabras.every(p => t.includes(p));
    return {
      canciones: this.canciones.filter((_, i) => coincide(this.indice[i])),
      albumes: this.albumes.filter(a => coincide(normalizar(a.titulo + " " + a.artista))),
      artistas: this.artistas.filter(a => coincide(normalizar(a.nombre))),
    };
  }
}
