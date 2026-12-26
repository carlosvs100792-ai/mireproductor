/** Acceso a IndexedDB: canciones, carátulas, playlists y preferencias. */

const NOMBRE = "mireproductor";
const VERSION = 1;
let conexion = null;

function abrir() {
  conexion ??= new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(NOMBRE, VERSION);
    peticion.onupgradeneeded = () => {
      const bd = peticion.result;
      bd.createObjectStore("pistas", { keyPath: "id" });     // datos de cada canción
      bd.createObjectStore("audio");                          // id de canción -> Blob
      bd.createObjectStore("caratulas");                      // huella de la imagen -> Blob
      bd.createObjectStore("playlists", { keyPath: "id" });
      bd.createObjectStore("ajustes");                        // preferencias y cola
    };
    peticion.onsuccess = () => {
      const bd = peticion.result;
      bd.onclose = () => { conexion = null; };
      bd.onversionchange = () => { bd.close(); conexion = null; };
      resolver(bd);
    };
    peticion.onerror = () => { conexion = null; rechazar(peticion.error); };
    peticion.onblocked = () => rechazar(new Error("La base de datos está abierta en otra ventana."));
  });
  return conexion;
}

/**
 * Ejecuta `trabajo` dentro de una transacción y espera a que quede guardada.
 * iOS puede cerrar la conexión mientras la app está en segundo plano: si pasa, se reabre una vez.
 */
export async function transaccion(almacenes, modo, trabajo, reintento = true) {
  try {
    const bd = await abrir();
    return await new Promise((resolver, rechazar) => {
      const tx = bd.transaction(almacenes, modo);
      let resultado;
      tx.oncomplete = () => resolver(resultado instanceof IDBRequest ? resultado.result : resultado);
      tx.onabort = () => rechazar(tx.error ?? new Error("Operación cancelada"));
      tx.onerror = () => {};
      resultado = trabajo(tx);
    });
  } catch (error) {
    const perdida = ["InvalidStateError", "UnknownError", "TransactionInactiveError"].includes(error?.name);
    if (!perdida || !reintento) throw error;
    conexion = null;
    return transaccion(almacenes, modo, trabajo, false);
  }
}

// Una página que se cierra con una escritura a medias puede dejar bloqueada la base de datos
// para la siguiente. Al salir se suelta la conexión; si la página vuelve, se abre otra.
globalThis.addEventListener?.("pagehide", () => {
  conexion?.then(bd => bd.close(), () => {});
  conexion = null;
});

// --- Archivos binarios ---

/**
 * Lo normal es guardar un Blob, que Safari deja en disco sin ocupar memoria. Si el navegador
 * no lo admite (WebKit en modo privado, por ejemplo), se guardan sus bytes.
 */
let admiteBlob = null;
export async function empaquetar(blob) {
  admiteBlob ??= guardar("ajustes", new Blob(["x"]), "prueba").then(() => borrar("ajustes", "prueba")).then(() => true, () => false);
  return await admiteBlob ? blob : { tipo: blob.type, datos: await blob.arrayBuffer() };
}
export const desempaquetar = x => !x || x instanceof Blob ? x : new Blob([x.datos], { type: x.tipo });

export const leer = (almacen, clave) =>
  transaccion(almacen, "readonly", tx => tx.objectStore(almacen).get(clave));
export const leerTodo = almacen =>
  transaccion(almacen, "readonly", tx => tx.objectStore(almacen).getAll());
export const claves = almacen =>
  transaccion(almacen, "readonly", tx => tx.objectStore(almacen).getAllKeys());
export const guardar = (almacen, valor, clave) =>
  transaccion(almacen, "readwrite", tx => { tx.objectStore(almacen).put(valor, clave); });
export const borrar = (almacen, clave) =>
  transaccion(almacen, "readwrite", tx => { tx.objectStore(almacen).delete(clave); });
