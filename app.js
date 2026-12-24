// ==========================================
// 1. BIBLIOTECA
// Los relatos viven en la carpeta relatos/ (un archivo .md por relato) y su orden en relatos/indice.json.
// Para añadir o editar un relato no hace falta tocar este archivo: ver README.md.
// ==========================================
let RELATOS = [];
let MUSICA_MENU = null;

const CLAVES_RELATO = ['titulo', 'etiqueta', 'sinopsis', 'color'];
const CLAVES_ESCENA = ['imagen', 'imagen-posicion', 'imagen-descripcion', 'musica', 'musica-nombre', 'fondo', 'acento'];

// Lee las líneas "clave: valor" del principio de un bloque
function leerClaves(lineas, permitidas) {
  const datos = {};
  while (lineas.length && !lineas[0].trim()) lineas.shift();
  let i = 0;
  for (; i < lineas.length; i++) {
    const m = /^([a-z-]+):\s*(.*)$/.exec(lineas[i].trim());
    if (!m || !permitidas.includes(m[1])) break;
    datos[m[1]] = m[2].trim();
  }
  return [datos, lineas.slice(i)];
}

function parsearRelato(id, texto) {
  const partes = texto.replace(/\r\n?/g, '\n').split(/^## /m);
  const [datos] = leerClaves(partes[0].split('\n').filter(l => l.trim()), CLAVES_RELATO);

  const escenas = partes.slice(1).map(bloque => {
    const lineas = bloque.split('\n');
    const titulo = lineas.shift().trim();
    const [d, resto] = leerClaves(lineas, CLAVES_ESCENA);
    const parrafos = resto.join('\n')
      .split(/\n\s*\n/)
      .map(p => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);
    return {
      titulo,
      imagen: d.imagen,
      posicionImagen: d['imagen-posicion'],
      descripcionImagen: d['imagen-descripcion'],
      audioUrl: d.musica || '',
      pistaNombre: d['musica-nombre'] || '',
      bg: d.fondo,
      accent: d.acento,
      parrafos
    };
  });

  return {
    id,
    titulo: datos.titulo || id,
    etiqueta: datos.etiqueta || '',
    sinopsis: datos.sinopsis || '',
    colorTema: datos.color || '#d97736',
    escenas
  };
}

async function pedir(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res;
}

async function cargarBiblioteca() {
  const grid = document.getElementById('grid-relatos');
  grid.innerHTML = '<p class="estado-biblioteca">Cargando relatos…</p>';
  try {
    const indice = await (await pedir('relatos/indice.json')).json();
    MUSICA_MENU = indice.musicaMenu || null;
    const textos = await Promise.all(indice.relatos.map(id => pedir(`relatos/${id}.md`).then(r => r.text())));
    RELATOS = indice.relatos.map((id, i) => parsearRelato(id, textos[i]));
    renderizarMenu();
  } catch (e) {
    console.error('No se pudo cargar la biblioteca:', e);
    grid.innerHTML = location.protocol === 'file:'
      ? '<p class="estado-biblioteca">Los relatos no cargan al abrir el archivo directamente. Abre la página con un servidor local (ver README.md).</p>'
      : '<p class="estado-biblioteca">No se pudieron cargar los relatos. Recarga la página para intentarlo de nuevo.</p>';
  }
  aplicarRuta();
}

// Escapa el texto y convierte *así* en cursiva
function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const formatear = texto => esc(texto).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

// ==========================================
// CONTADOR DE LECTURAS (el servidor está en contador/; las cifras, en estadisticas.html)
// Cuenta como mucho una apertura y una lectura completa por relato, navegador y día.
// No usa cookies ni envía datos del lector: solo el relato, el tipo de evento y categorías generales
// (celular o computadora, sistema y de dónde llegó). El país lo añade Cloudflare.
// ==========================================
const CONTADOR_URL = 'https://pluma-contador.cesar-cor-itu.workers.dev';
const SITIO_PUBLICADO = 'fxapollo.github.io';

// El navegador del autor guarda su llave al abrir el enlace secreto de estadisticas.html
function esAutor() {
  try { return Boolean(localStorage.getItem('pluma:llave')); } catch (e) { return false; }
}

// Categorías generales de la visita (no identifican a nadie)
function describirVisita() {
  const ua = navigator.userAgent;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const sistema = /iPhone|iPod/.test(ua) || ipad ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac'
    : /CrOS/.test(ua) ? 'Otro'
    : /Linux/.test(ua) ? 'Linux' : 'Otro';
  const dispositivo = ipad || /Tablet/i.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet'
    : /Mobi|iPhone|iPod|Android/.test(ua) ? 'celular' : 'computadora';

  // Procedencia: la app que abrió el enlace (Instagram y Facebook se delatan en su navegador) o la página anterior
  const ref = document.referrer.toLowerCase();
  let host = '';
  try { host = ref ? new URL(ref).hostname : ''; } catch (e) { host = ref; }
  const origen = /instagram/i.test(ua) || host.includes('instagram') ? 'Instagram'
    : /FBAN|FBAV|FB_IAB/.test(ua) || /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host) ? 'Facebook'
    : ref.includes('whatsapp') ? 'WhatsApp'
    : /(^|\.)google\./.test(host) || ref.includes('com.google') ? 'Google'
    : /(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host) ? 'X (Twitter)'
    : host.includes('tiktok') ? 'TikTok'
    : /bing\.|duckduckgo\.|yahoo\.|ecosia\.|yandex\./.test(host) ? 'Otro buscador'
    : !host || host === location.hostname ? 'Directo o app' : 'Otro sitio';

  return { dispositivo, sistema, origen };
}
const VISITA = describirVisita(); // La procedencia se mira al cargar, antes de navegar dentro del sitio

function contar(relato, tipo) {
  if (!CONTADOR_URL || location.hostname !== SITIO_PUBLICADO) return; // Las pruebas locales no cuentan
  if (esAutor()) return; // Las visitas del autor no cuentan
  const clave = `contado:${relato}:${tipo}`;
  const hoy = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(clave) === hoy) return;
    localStorage.setItem(clave, hoy);
  } catch (e) { /* Sin almacenamiento: se cuenta igual */ }
  fetch(`${CONTADOR_URL}/evento`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(tipo === 'abierto' ? { relato, tipo, ...VISITA } : { relato, tipo }),
    keepalive: true
  }).catch(() => { /* Si el contador falla, la lectura sigue igual */ });
}

// ==========================================
// 2. MOTOR DE NAVEGACIÓN, NAVBAR Y AUDIO
// ==========================================
const TITULO_SITIO = 'La Pluma del Fénix';
const TITULO_INICIO = document.title;

const canales = [new Audio(), new Audio()];
canales.forEach(c => { c.loop = true; c.crossOrigin = "anonymous"; });

let activo = 0;
let urlActual = "";
let iniciado = false;
let muteado = false;
let enLectura = false;
let relatoActual = null;
let fadeInterval = null;
let observer = null;
let imgObserver = null;
let finObserver = null;
let ultimoScroll = 0;

// ---------- Comodidad de lectura ----------
const TAMANOS_LETRA = [0.8, 0.9, 1, 1.15, 1.3, 1.5];
let nivelLetra = 2;
try {
  const guardado = parseInt(localStorage.getItem('nivelLetra'), 10);
  if (TAMANOS_LETRA[guardado]) nivelLetra = guardado;
} catch (e) { /* Almacenamiento bloqueado: se usa el tamaño normal */ }

function aplicarLetra() {
  document.documentElement.style.setProperty('--escala-letra', TAMANOS_LETRA[nivelLetra]);
  document.getElementById('btn-letra-menos').disabled = nivelLetra === 0;
  document.getElementById('btn-letra-mas').disabled = nivelLetra === TAMANOS_LETRA.length - 1;
}

function cambiarLetra(cambio) {
  // Recordar el párrafo que se está leyendo para no perder el lugar
  const centro = window.innerHeight / 2;
  const ancla = window.scrollY < 40 ? null : [...document.querySelectorAll('.escena p')]
    .find(p => p.getBoundingClientRect().bottom > centro);
  const medir = () => {
    const r = ancla.getBoundingClientRect();
    return { top: r.top, alto: r.height };
  };
  const antes = ancla && medir();

  nivelLetra = Math.min(TAMANOS_LETRA.length - 1, Math.max(0, nivelLetra + cambio));
  aplicarLetra();
  try { localStorage.setItem('nivelLetra', nivelLetra); } catch (e) { /* Sin almacenamiento */ }

  if (ancla) {
    const despues = medir();
    const avance = Math.max(0, (centro - antes.top) / antes.alto);
    window.scrollBy({ top: despues.top + avance * despues.alto - (antes.top + avance * antes.alto), behavior: 'instant' });
  }
  ultimoScroll = window.scrollY; // Evita que el navbar se oculte por este ajuste
  actualizarProgreso();
}

function actualizarProgreso() {
  const total = document.documentElement.scrollHeight - window.innerHeight;
  const avance = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
  document.getElementById('barra-progreso').style.transform = `scaleX(${avance})`;
}

// Tiempo estimado a ritmo pausado (180 palabras por minuto)
function minutosLectura(relato) {
  const palabras = relato.escenas.flatMap(e => e.parrafos).join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(palabras / 180));
}

// Construir tarjetas del menú de relatos: cada una es un enlace a #id-del-relato
function renderizarMenu() {
  const grid = document.getElementById('grid-relatos');
  grid.innerHTML = RELATOS.map(relato => `
    <a class="tarjeta-relato" href="#${encodeURIComponent(relato.id)}" style="--color-relato: ${esc(relato.colorTema)}">
      <div>
        <div class="tarjeta-meta">${esc(relato.etiqueta)} • ${minutosLectura(relato)} min</div>
        <h3>${formatear(relato.titulo)}</h3>
        <p>${formatear(relato.sinopsis)}</p>
      </div>
      <div class="leer-link">Leer relato →</div>
    </a>
  `).join('');
}

// ---------- Rutas: cada relato tiene su enlace (#plata) y el botón Atrás vuelve al menú ----------
function idEnRuta() {
  try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; }
}

function irA(id) {
  history.pushState(null, '', id ? `#${encodeURIComponent(id)}` : location.pathname + location.search);
  aplicarRuta();
}

function aplicarRuta() {
  if (!iniciado) return; // La portada decide al entrar
  const id = idEnRuta();
  const relato = RELATOS.find(r => r.id === id);
  if (relato) {
    if (!enLectura || relatoActual !== id) mostrarRelato(relato);
    return;
  }
  // Mientras carga la biblioteca se espera; si el relato no existe se limpia el enlace
  if (id && RELATOS.length) history.replaceState(null, '', location.pathname + location.search);
  mostrarMenu();
}

window.addEventListener('hashchange', aplicarRuta);

function abrirRelato(id) { irA(id); }
function volverAlMenu() { if (enLectura) irA(''); }

// Paso 1 -> Paso 2: Entrar desde la portada (al menú o al relato del enlace)
function comenzarExperiencia(conSonido) {
  iniciado = true;
  muteado = !conSonido;
  document.getElementById('btn-mute').textContent = muteado ? 'Activar sonido' : 'Silenciar';

  const prologo = document.getElementById('prologo');
  prologo.classList.add('desvanecer');
  setTimeout(() => prologo.classList.add('oculto'), 1100);

  aplicarRuta();
}

function mostrarMenu() {
  const veniaDeLectura = enLectura;
  enLectura = false;
  relatoActual = null;
  document.title = TITULO_INICIO;

  // Restaurar colores base
  document.documentElement.style.setProperty('--bg', '#0c0b0e');
  document.documentElement.style.setProperty('--accent', '#d97736');

  document.getElementById('navbar').classList.remove('nav-oculta');
  ['btn-volver', 'control-letra', 'barra-progreso'].forEach(i => document.getElementById(i).classList.add('oculto'));
  document.getElementById('vista-lector').classList.add('oculto');
  document.getElementById('vista-menu').classList.remove('oculto');
  document.getElementById('link-estadisticas').classList.toggle('oculto', !esAutor());
  if (veniaDeLectura) {
    const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: sinMovimiento ? 'instant' : 'smooth' });
  }

  reproducirFondo();
}

// Paso 2 -> Paso 3: Abrir un relato en el lector inmersivo
function mostrarRelato(relato) {
  enLectura = true;
  relatoActual = relato.id;
  document.title = `${relato.titulo} | ${TITULO_SITIO}`;
  window.scrollTo({ top: 0, behavior: 'instant' });
  ultimoScroll = 0;

  document.getElementById('navbar').classList.remove('nav-oculta');
  document.getElementById('vista-menu').classList.add('oculto');
  document.getElementById('link-estadisticas').classList.add('oculto');
  ['btn-volver', 'control-letra', 'barra-progreso'].forEach(i => document.getElementById(i).classList.remove('oculto'));

  const lector = document.getElementById('vista-lector');
  lector.classList.remove('oculto');

  lector.innerHTML = relato.escenas.map(escena => {
    const imgHTML = escena.imagen
      ? `<img src="${esc(escena.imagen)}" alt="${esc(escena.descripcionImagen || escena.titulo)}" class="ilustracion-escena" width="1080" height="602" loading="lazy" decoding="async">`
      : '';
    const alInicio = escena.posicionImagen === 'inicio';

    return `
      <section class="escena"
               data-titulo="${esc(escena.pistaNombre)}"
               data-audio="${esc(escena.audioUrl)}"
               data-bg="${esc(escena.bg)}"
               data-accent="${esc(escena.accent)}">
        ${alInicio ? imgHTML : ''}
        <h2>${formatear(escena.titulo)}</h2>
        ${escena.parrafos.map(p => `<p>${formatear(p)}</p>`).join('')}
        ${!alInicio ? imgHTML : ''}
      </section>
    `;
  }).join('') + `
    <div class="pie-relato">
      <button class="btn-iniciar" onclick="volverAlMenu()">← Volver a todos los relatos</button>
      <button class="btn-silencio" id="btn-compartir" onclick="compartirRelato()">Compartir este relato</button>
    </div>
  `;

  if (observer) observer.disconnect();
  observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && enLectura) {
        activarEscena(entry.target);
      }
    });
  }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 }); // Activa la escena que cruza el centro, sin importar su largo

  document.querySelectorAll('.escena').forEach(escena => observer.observe(escena));

  // Observer dedicado para revelar cada ilustración sin spoilers
  if (imgObserver) imgObserver.disconnect();
  imgObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revelada');
        imgObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.35 });

  document.querySelectorAll('.ilustracion-escena').forEach(img => imgObserver.observe(img));

  // Lectura completa: cuando el lector llega al pie del relato
  if (finObserver) finObserver.disconnect();
  finObserver = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting) && relatoActual === relato.id) {
      contar(relato.id, 'completo');
      finObserver.disconnect();
    }
  });
  finObserver.observe(lector.querySelector('.pie-relato'));

  const primera = document.querySelector('.escena');
  if (primera) activarEscena(primera);
  actualizarProgreso();
  contar(relato.id, 'abierto');
}

async function compartirRelato() {
  const relato = RELATOS.find(r => r.id === relatoActual);
  const url = location.href;
  const boton = document.getElementById('btn-compartir');
  if (navigator.share) {
    try { await navigator.share({ title: relato ? relato.titulo : TITULO_SITIO, url }); } catch (e) { /* Cancelado */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    boton.textContent = 'Enlace copiado';
  } catch (e) {
    boton.textContent = url;
  }
}

// Navbar inteligente: desaparece al bajar en la lectura, reaparece al subir o mover el mouse arriba
window.addEventListener('scroll', () => {
  if (!enLectura) return;
  const scrollActual = window.scrollY;
  const navbar = document.getElementById('navbar');

  if (scrollActual > ultimoScroll && scrollActual > 120) {
    navbar.classList.add('nav-oculta');
  } else {
    navbar.classList.remove('nav-oculta');
  }
  ultimoScroll = scrollActual;
  actualizarProgreso();
});
window.addEventListener('resize', () => { if (enLectura) actualizarProgreso(); });

document.addEventListener('mousemove', (e) => {
  if (enLectura && e.clientY < 70) {
    document.getElementById('navbar').classList.remove('nav-oculta');
  }
});

// ---------- Música ----------
// Lo que debería sonar ahora: la escena activa en la lectura, o la música del menú
function pistaDeFondo() {
  if (enLectura) {
    const escena = document.querySelector('.escena.activa') || document.querySelector('.escena');
    return escena ? { url: escena.dataset.audio, titulo: escena.dataset.titulo } : { url: '', titulo: '' };
  }
  return MUSICA_MENU ? { url: MUSICA_MENU.archivo, titulo: MUSICA_MENU.nombre } : { url: '', titulo: '' };
}

function reproducirFondo() {
  if (muteado) {
    document.getElementById('pista-actual').textContent = 'En silencio';
    return;
  }
  const pista = pistaDeFondo();
  crossfadeAudio(pista.url, pista.titulo);
}

// Fundido entre la pista actual y la nueva; sin URL, la música se apaga suavemente
function crossfadeAudio(nuevaUrl, titulo) {
  if (!iniciado || muteado) return;
  nuevaUrl = nuevaUrl || '';
  document.getElementById('pista-actual').textContent = nuevaUrl ? titulo : (enLectura ? 'Sin música' : 'Elige un relato');
  if (nuevaUrl === urlActual) return;
  urlActual = nuevaUrl;

  const saliente = canales[activo];
  let entrante = null;
  if (nuevaUrl) {
    activo = activo === 0 ? 1 : 0;
    entrante = canales[activo];
    entrante.src = nuevaUrl;
    entrante.volume = 0;
    entrante.play().catch(e => {
      console.log("Esperando interacción:", e);
      if (urlActual === nuevaUrl) urlActual = ""; // Permite reintentar en la siguiente escena
    });
  }

  clearInterval(fadeInterval);
  const volumenInicial = saliente.volume;
  let paso = 0;
  const pasosTotales = 25;
  fadeInterval = setInterval(() => {
    paso++;
    const progreso = paso / pasosTotales;
    if (entrante) entrante.volume = muteado ? 0 : Math.min(0.85, progreso * 0.85);
    saliente.volume = muteado ? 0 : Math.max(0, (1 - progreso) * volumenInicial);

    if (paso >= pasosTotales) {
      clearInterval(fadeInterval);
      saliente.pause();
    }
  }, 100);
}

function activarEscena(el) {
  document.querySelectorAll('.escena').forEach(s => s.classList.remove('activa'));
  el.classList.add('activa');

  document.documentElement.style.setProperty('--bg', el.dataset.bg || '#0c0b0e');
  document.documentElement.style.setProperty('--accent', el.dataset.accent || '#d97736');

  if (!muteado) {
    crossfadeAudio(el.dataset.audio, el.dataset.titulo);
  }
}

function toggleMute() {
  muteado = !muteado;
  document.getElementById('btn-mute').textContent = muteado ? 'Activar sonido' : 'Silenciar';

  if (muteado) {
    clearInterval(fadeInterval);
    canales.forEach(c => { c.volume = 0; c.pause(); });
    document.getElementById('pista-actual').textContent = 'En silencio';
    return;
  }

  const pista = pistaDeFondo();
  if (pista.url && urlActual === pista.url && canales[activo].src) {
    canales[activo].volume = 0.85;
    canales[activo].play().catch(e => console.log("Esperando interacción:", e));
    document.getElementById('pista-actual').textContent = pista.titulo;
  } else {
    reproducirFondo();
  }
}

// Inicializar al cargar
aplicarLetra();
cargarBiblioteca();
