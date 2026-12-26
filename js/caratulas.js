/** Entrega carátulas a la interfaz y a la pantalla de bloqueo, con memoria limitada. */
import * as bd from "./bd.js";

const LIMITE = 250;
const urls = new Map(); // id -> promesa de dirección

/** Dirección para <img>, o null si no existe. */
export function direccion(id) {
  if (!id) return Promise.resolve(null);
  if (!urls.has(id)) {
    urls.set(id, bd.leer("caratulas", id).then(b => b ? URL.createObjectURL(bd.desempaquetar(b)) : null).catch(() => { urls.delete(id); return null; }));
    if (urls.size > LIMITE) {
      const [viejo, promesa] = urls.entries().next().value;
      urls.delete(viejo);
      // Se espera un poco: puede quedar alguna imagen cargándose con esa dirección.
      promesa.then(u => u && setTimeout(() => URL.revokeObjectURL(u), 30000));
    }
  }
  return urls.get(id);
}

/** Imagen incrustada en texto: la pantalla de bloqueo no siempre acepta direcciones internas. */
export async function incrustada(id) {
  const blob = id && bd.desempaquetar(await bd.leer("caratulas", id).catch(() => null));
  if (!blob) return null;
  return new Promise(resolver => {
    const lector = new FileReader();
    lector.onload = () => resolver(lector.result);
    lector.onerror = () => resolver(null);
    lector.readAsDataURL(blob);
  });
}
