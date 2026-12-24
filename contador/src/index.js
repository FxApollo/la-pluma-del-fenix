// Contador de lecturas de La Pluma del Fénix (Cloudflare Worker + D1).
// POST /evento  {"relato": "plata", "tipo": "abierto" | "completo"}  -> suma 1 al día de hoy
// GET  /cifras  (con la cabecera Authorization: Bearer <llave>)     -> todas las cifras en JSON
// La llave es un secreto del Worker (LLAVE_CIFRAS): npx wrangler secret put LLAVE_CIFRAS
// Con cada apertura llegan también el tipo de dispositivo, el sistema y la procedencia (categorías fijas);
// el país lo da Cloudflare. No usa cookies ni guarda IP ni datos de los lectores: solo totales por día.

const TIPOS = new Set(['abierto', 'completo']);
const PERMITIDOS = {
  dispositivo: ['celular', 'tablet', 'computadora'],
  sistema: ['iOS', 'Android', 'Windows', 'Mac', 'Linux', 'Otro'],
  origen: ['WhatsApp', 'Google', 'Instagram', 'Facebook', 'X (Twitter)', 'TikTok', 'Otro buscador', 'Otro sitio', 'Directo o app']
};
const elegir = (dimension, valor) => PERMITIDOS[dimension].includes(valor) ? valor : 'Desconocido';
const ORIGENES = ['https://fxapollo.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000'];
const INDICE = 'https://fxapollo.github.io/la-pluma-del-fenix/relatos/indice.json';

// Solo se cuentan relatos que existen en la biblioteca publicada
let relatosCache = null;
let cacheHasta = 0;
async function relatosValidos() {
  if (relatosCache && Date.now() < cacheHasta) return relatosCache;
  try {
    const res = await fetch(INDICE, { cf: { cacheTtl: 300 } });
    const indice = await res.json();
    relatosCache = new Set(indice.relatos);
    cacheHasta = Date.now() + 5 * 60 * 1000;
  } catch (e) {
    if (!relatosCache) relatosCache = new Set();
  }
  return relatosCache;
}

function cabeceras(origen) {
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin'
  };
  if (ORIGENES.includes(origen)) h['Access-Control-Allow-Origin'] = origen;
  return h;
}

// Compara la llave sin revelar por el tiempo de respuesta cuántos caracteres coinciden
async function llaveValida(request, env) {
  const recibida = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!env.LLAVE_CIFRAS || !recibida) return false;
  const [a, b] = await Promise.all([recibida, env.LLAVE_CIFRAS].map(t =>
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
  return crypto.subtle.timingSafeEqual(a, b);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origen = request.headers.get('Origin') || '';
    const h = cabeceras(origen);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });

    if (url.pathname === '/evento' && request.method === 'POST') {
      if (!ORIGENES.includes(origen)) return new Response('Origen no permitido', { status: 403, headers: h });
      let datos;
      try {
        datos = JSON.parse(await request.text());
      } catch (e) {
        return new Response('JSON inválido', { status: 400, headers: h });
      }
      const relato = String(datos.relato || '');
      const tipo = String(datos.tipo || '');
      if (!TIPOS.has(tipo) || !(await relatosValidos()).has(relato)) {
        return new Response('Evento inválido', { status: 400, headers: h });
      }
      const fecha = new Date().toISOString().slice(0, 10);
      const consultas = [env.DB.prepare(
        `INSERT INTO eventos (fecha, relato, tipo, cuenta) VALUES (?1, ?2, ?3, 1)
         ON CONFLICT (fecha, relato, tipo) DO UPDATE SET cuenta = cuenta + 1`
      ).bind(fecha, relato, tipo)];

      if (tipo === 'abierto') {
        const pais = String(request.cf?.country || '');
        const valores = {
          dispositivo: elegir('dispositivo', datos.dispositivo),
          sistema: elegir('sistema', datos.sistema),
          origen: elegir('origen', datos.origen),
          pais: /^[A-Z]{2}$/.test(pais) && !['XX', 'T1'].includes(pais) ? pais : 'Desconocido'
        };
        for (const [dimension, valor] of Object.entries(valores)) {
          consultas.push(env.DB.prepare(
            `INSERT INTO desglose (fecha, relato, dimension, valor, cuenta) VALUES (?1, ?2, ?3, ?4, 1)
             ON CONFLICT (fecha, relato, dimension, valor) DO UPDATE SET cuenta = cuenta + 1`
          ).bind(fecha, relato, dimension, valor));
        }
      }
      await env.DB.batch(consultas);
      return new Response(null, { status: 204, headers: h });
    }

    if (url.pathname === '/cifras' && request.method === 'GET') {
      if (!(await llaveValida(request, env))) {
        return new Response('Llave inválida', { status: 401, headers: { ...h, 'Cache-Control': 'no-store' } });
      }
      const [eventos, desglose] = await env.DB.batch([
        env.DB.prepare('SELECT fecha, relato, tipo, cuenta FROM eventos ORDER BY fecha, relato, tipo'),
        env.DB.prepare('SELECT fecha, relato, dimension, valor, cuenta FROM desglose ORDER BY fecha, relato, dimension, valor')
      ]);
      return Response.json({ eventos: eventos.results, desglose: desglose.results }, {
        headers: { ...h, 'Cache-Control': 'no-store' }
      });
    }

    return new Response('La Pluma del Fénix · contador de lecturas', { status: 404, headers: h });
  }
};
