/** Lee archivos ZIP sin cargarlos enteros en memoria: cada canción se extrae por separado. */

const estricto = new TextDecoder("utf-8", { fatal: true });
const antiguo = new TextDecoder("windows-1252");
/** No todos los programas indican que los nombres van en UTF-8: se comprueba. */
function nombreDe(bytes) { try { return estricto.decode(bytes); } catch { return antiguo.decode(bytes); } }

/** @returns {Promise<{ruta: string, tamano: number, abrir: () => Promise<Blob>}[]>} */
export async function leerZip(archivo) {
  const leer = async (a, b) => new DataView(await archivo.slice(a, b).arrayBuffer());

  // El índice está al final, después de un posible comentario de hasta 64 KB.
  const inicioCola = Math.max(0, archivo.size - 65557);
  const cola = await leer(inicioCola, archivo.size);
  let fin = cola.byteLength - 22;
  while (fin >= 0 && cola.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("El ZIP está incompleto o dañado. Vuelve a descargarlo.");
  const cantidad = cola.getUint16(fin + 10, true);
  const largo = cola.getUint32(fin + 12, true), inicio = cola.getUint32(fin + 16, true);
  if (cantidad === 0xffff || inicio === 0xffffffff) throw new Error("El ZIP es demasiado grande. Divídelo en partes de menos de 4 GB.");

  const indice = await leer(inicio, inicio + largo), entradas = [];
  for (let p = 0, i = 0; i < cantidad && p + 46 <= indice.byteLength; i++) {
    if (indice.getUint32(p, true) !== 0x02014b50) break;
    const marcas = indice.getUint16(p + 8, true), metodo = indice.getUint16(p + 10, true);
    const comprimido = indice.getUint32(p + 20, true), tamano = indice.getUint32(p + 24, true);
    const n = indice.getUint16(p + 28, true), extra = indice.getUint16(p + 30, true), nota = indice.getUint16(p + 32, true);
    const posicion = indice.getUint32(p + 42, true);
    const bytes = new Uint8Array(indice.buffer, indice.byteOffset + p + 46, n);
    const ruta = nombreDe(bytes).replaceAll("\\", "/");
    p += 46 + n + extra + nota;
    if (ruta.endsWith("/") || ruta.startsWith("__MACOSX/")) continue;
    entradas.push({
      ruta, tamano,
      async abrir() {
        if (marcas & 1) throw new Error("El ZIP tiene contraseña.");
        const local = await leer(posicion, posicion + 30);
        if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) throw new Error("ZIP dañado");
        const desde = posicion + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        const datos = archivo.slice(desde, desde + comprimido);
        if (metodo === 0) return datos;
        if (metodo !== 8) throw new Error("Compresión no admitida");
        return new Response(datos.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
      },
    });
  }
  return entradas;
}
