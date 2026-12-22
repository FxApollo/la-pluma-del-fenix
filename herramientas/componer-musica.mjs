// Compone la música de espera del sitio (la del menú de relatos), sin dependencias.
// Uso (macOS): node herramientas/componer-musica.mjs [pista ...]
// Sin argumentos genera todas. Escribe musica/<pista>.m4a con el codificador AAC de macOS (afconvert).
// Cada pista es un bucle sin cortes: lo que suena después del final se suma al principio.

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const SR = 44100;
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const COLA = 12; // segundos que se doblan al inicio del bucle

// ---------- Utilidades ----------
const TAB = 4096;
const SENO = new Float32Array(TAB + 1);
for (let i = 0; i <= TAB; i++) SENO[i] = Math.sin((2 * Math.PI * i) / TAB);
function sen(ciclos) {
  const x = (ciclos - Math.floor(ciclos)) * TAB;
  const i = x | 0;
  return SENO[i] + (SENO[i + 1] - SENO[i]) * (x - i);
}

function midi(nombre) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(nombre);
  if (!m) throw new Error('Nota inválida: ' + nombre);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  return 12 * (Number(m[3]) + 1) + base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const hz = n => 440 * 2 ** ((midi(n) - 69) / 12);

function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Envolvente de igual potencia: los fundidos entre sonidos no dejan huecos
function envolvente(t, d, ataque, caida) {
  if (t < 0) return 0;
  if (t < ataque) return Math.sin((Math.PI / 2) * (t / ataque));
  if (t < d) return 1;
  if (t < d + caida) return Math.cos((Math.PI / 2) * ((t - d) / caida));
  return 0;
}

const panorama = p => [Math.cos((p * Math.PI) / 2), Math.sin((p * Math.PI) / 2)];

// ---------- Pista ----------
function nuevaPista(L) {
  const n = Math.ceil((L + COLA) * SR);
  const bus = () => [new Float32Array(n), new Float32Array(n)];
  return { L, N: Math.round(L * SR), n, cerca: bus(), lejos: bus(), azar: azar(L * 7919) };
}

// Suma una voz de partes senoidales: [frecuencia(t) o número, amplitud, fase, gananciaL, gananciaR]
function tocar(pista, { t, duracion, lejos, ganancia, partes, env }) {
  const [bL, bR] = lejos ? pista.lejos : pista.cerca;
  const s0 = Math.max(0, Math.floor(t * SR));
  const s1 = Math.min(pista.n, Math.ceil((t + duracion) * SR));
  for (let s = s0; s < s1; s++) {
    const tt = s / SR - t;
    const e = env(tt) * ganancia;
    if (e === 0) continue;
    let l = 0, r = 0;
    for (const [f, a, ph, gl, gr] of partes) {
      const v = a * sen(f * tt + ph);
      l += v * gl;
      r += v * gr;
    }
    bL[s] += l * e;
    bR[s] += r * e;
  }
}

// Colchón armónico suave (osciladores ligeramente desafinados)
function colchon(pista, { notas, t, d, amp, ataque = 5, caida = 7, armonicos = 5, caidaArm = 1.7, desafine = 6, ancho = 0.6, lejos = false }) {
  notas.forEach((nombre, ni) => {
    const f0 = hz(nombre);
    const partes = [];
    [-1, 0, 1].forEach(v => {
      const f = f0 * 2 ** ((v * desafine) / 1200);
      const [gl, gr] = panorama(0.5 + v * (ancho / 2) * (ni % 2 ? 1 : -1));
      for (let k = 1; k <= armonicos && f * k < 7000; k++) {
        partes.push([f * k, 1 / k ** caidaArm, pista.azar(), gl, gr]);
      }
    });
    const suma = partes.reduce((s, p) => s + p[1], 0) / 3;
    const fase = pista.azar() * 6.28;
    tocar(pista, {
      t, duracion: d + caida, lejos, ganancia: amp / suma, partes,
      env: tt => envolvente(tt, d, ataque, caida) * (1 + 0.07 * Math.sin(2 * Math.PI * 0.11 * tt + fase))
    });
  });
}

// Piano suave (parciales con leve inarmonicidad)
function piano(pista, { nota, t, amp, pan = 0.5, decaimiento = 0.55, dur = 7, lejos = false }) {
  const f0 = hz(nota);
  const [gl, gr] = panorama(pan);
  const partes = [];
  for (let k = 1; k <= 10; k++) {
    const f = f0 * k * Math.sqrt(1 + 0.00035 * k * k);
    if (f > 9000) break;
    partes.push([f, (1 / k ** 1.3) * (k === 1 ? 1 : 0.6), 0, gl, gr, decaimiento * (1 + 0.45 * (k - 1))]);
  }
  for (const p of partes) {
    const [f, a, ph, l, r, dk] = p;
    tocar(pista, {
      t, duracion: dur, lejos, ganancia: amp, partes: [[f, a, ph, l, r]],
      env: tt => Math.min(1, tt / 0.008) * Math.exp(-dk * tt) * (tt > dur - 0.6 ? (dur - tt) / 0.6 : 1)
    });
  }
}

// Celesta: el brillo de la luna
function celesta(pista, { nota, t, amp, pan = 0.5, lejos = true }) {
  const f0 = hz(nota);
  const [gl, gr] = panorama(pan);
  [[1, 1, 0.55], [2.756, 0.32, 1.3], [5.404, 0.12, 2.4], [8.933, 0.05, 3.6]].forEach(([razon, a, dk]) => {
    if (f0 * razon > 12000) return;
    tocar(pista, {
      t, duracion: 9, lejos, ganancia: amp, partes: [[f0 * razon, a, 0, gl, gr]],
      env: tt => Math.min(1, tt / 0.005) * Math.exp(-dk * tt) * (tt > 8.4 ? (9 - tt) / 0.6 : 1)
    });
  });
}

// Aullido: sube, se sostiene con vibrato y cae
function aullido(pista, { t, de, a, dur = 5, amp, pan = 0.5, lejos = false }) {
  const f1 = hz(de), f2 = hz(a);
  const [bL, bR] = lejos ? pista.lejos : pista.cerca;
  const [gl, gr] = panorama(pan);
  const s0 = Math.floor(t * SR), s1 = Math.min(pista.n, Math.ceil((t + dur) * SR));
  let fase = 0;
  for (let s = s0; s < s1; s++) {
    const tt = s / SR - t;
    const subida = Math.min(1, tt / 1.1);
    const suave = subida * subida * (3 - 2 * subida);
    const final = Math.max(0, (tt - (dur - 1.4)) / 1.4);
    const vib = Math.min(1, Math.max(0, tt - 1) / 1.5) * 0.35 * Math.sin(2 * Math.PI * 5.1 * tt);
    const f = f1 * (f2 / f1) ** suave * 2 ** ((vib - 3 * final * final) / 12);
    fase += f / SR;
    const v = (sen(fase) + 0.22 * sen(2 * fase) + 0.08 * sen(3 * fase)) * envolvente(tt, dur - 1.4, 0.7, 1.4) * amp;
    bL[s] += v * gl;
    bR[s] += v * gr;
  }
}

// Viento: ruido filtrado con ráfagas; periódico para que el bucle no se note
function viento(pista, { amp, centro = 600, Q = 1.3, rafagas = 0.5, semilla = 1 }) {
  const { N, L } = pista;
  const F = 4 * SR;
  const lfo = (t, ks, d) => ks.reduce((s, k, i) => s + Math.sin((2 * Math.PI * k * t) / L + d + i * 1.7), 0) / ks.length;
  return [0, 1].map(canal => {
    const rnd = azar(semilla * 101 + canal * 7);
    const y = new Float32Array(N + F);
    let low = 0, band = 0, energia = 0;
    for (let s = 0; s < N + F; s++) {
      const t = s / SR;
      const fc = centro * 2 ** (0.8 * lfo(t, [3, 5, 8], canal));
      const f = 2 * Math.sin((Math.PI * fc) / SR);
      const x = rnd() * 2 - 1;
      low += f * band;
      const high = x - low - band / Q;
      band += f * high;
      const g = 1 - rafagas + rafagas * (0.5 + 0.5 * lfo(t, [2, 7, 11], 0.4 + canal * 0.3)) ** 2;
      y[s] = band * g;
      energia += y[s] * y[s];
    }
    const escala = amp / Math.sqrt(energia / (N + F));
    const out = new Float32Array(N);
    for (let s = 0; s < N; s++) {
      if (s < F) {
        const x = s / F;
        out[s] = (y[s] * Math.sin((Math.PI / 2) * x) + y[N + s] * Math.cos((Math.PI / 2) * x)) * escala;
      } else out[s] = y[s] * escala;
    }
    return out;
  });
}

// Reverberación tipo Freeverb
function reverb(entrada, desplazamiento, sala = 0.93, amortiguacion = 0.35) {
  const fb = sala * 0.28 + 0.7, d = amortiguacion * 0.4;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map(t => ({ b: new Float32Array(t + desplazamiento), i: 0, f: 0 }));
  const alls = [556, 441, 341, 225].map(t => ({ b: new Float32Array(t + desplazamiento), i: 0 }));
  const out = new Float32Array(entrada.length);
  for (let s = 0; s < entrada.length; s++) {
    const x = entrada[s] * 0.015;
    let y = 0;
    for (const c of combs) {
      const o = c.b[c.i];
      c.f = o * (1 - d) + c.f * d;
      c.b[c.i] = x + c.f * fb;
      if (++c.i >= c.b.length) c.i = 0;
      y += o;
    }
    for (const a of alls) {
      const bo = a.b[a.i];
      const o = bo - y;
      a.b[a.i] = y + bo * 0.5;
      if (++a.i >= a.b.length) a.i = 0;
      y = o;
    }
    out[s] = y;
  }
  return out;
}

function mezclar(pista, { mojado = 0.55, vientoBus = null, brillo = 5500 }) {
  const { N, n } = pista;
  // 1. Doblar la cola sobre el inicio: la pista queda periódica
  const plegar = buf => {
    const p = new Float32Array(N);
    for (let s = 0; s < n; s++) p[s % N] += buf[s];
    return p;
  };
  const cerca = pista.cerca.map(plegar), lejos = pista.lejos.map(plegar);
  if (vientoBus) vientoBus.forEach((w, c) => { for (let s = 0; s < N; s++) cerca[c][s] += w[s]; });

  // 2. Reverb y filtros sobre dos vueltas; se queda la segunda (estado estable del bucle)
  const salida = [0, 1].map(c => {
    const env = new Float32Array(2 * N);
    for (let s = 0; s < 2 * N; s++) env[s] = cerca[c][s % N] + 2.2 * lejos[c][s % N];
    const wet = reverb(env, c * 23);
    const out = new Float32Array(N);
    const aLP = 1 - Math.exp((-2 * Math.PI * brillo) / SR);
    const aHP = 1 - Math.exp((-2 * Math.PI * 35) / SR);
    let lp = 0, hp = 0;
    for (let s = 0; s < 2 * N; s++) {
      const x = 0.8 * (cerca[c][s % N] + 0.3 * lejos[c][s % N]) + mojado * wet[s];
      lp += aLP * (x - lp);
      hp += aHP * (lp - hp);
      if (s >= N) out[s - N] = lp - hp;
    }
    return out;
  });

  // 3. Volumen común a todas las pistas (RMS -22 dBFS, pico máximo -1 dBFS)
  let suma = 0, pico = 0;
  for (const ch of salida) for (const v of ch) { suma += v * v; pico = Math.max(pico, Math.abs(v)); }
  const rms = Math.sqrt(suma / (2 * N));
  const g = Math.min(10 ** (-22 / 20) / rms, 10 ** (-1 / 20) / pico);
  salida.forEach(ch => { for (let s = 0; s < N; s++) ch[s] *= g; });
  return { salida, rmsDb: 20 * Math.log10(rms * g), picoDb: 20 * Math.log10(pico * g) };
}

function guardarWav(archivo, [L, R]) {
  const N = L.length;
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
  const rnd = azar(42);
  const q = v => Math.max(-32768, Math.min(32767, Math.round(v * 32767 + (rnd() - rnd()))));
  for (let s = 0; s < N; s++) {
    buf.writeInt16LE(q(L[s]), 44 + s * 4);
    buf.writeInt16LE(q(R[s]), 46 + s * 4);
  }
  fs.writeFileSync(archivo, buf);
}

// ---------- Las piezas ----------
const PIEZAS = {
  // Biblioteca: brasas tibias, re lidio
  menu() {
    const p = nuevaPista(64);
    colchon(p, { notas: ['D2', 'A2'], t: 0, d: 64, amp: 0.05, armonicos: 3, ataque: 8, caida: 8, desafine: 1.2 });
    [['D3', 'A3', 'E4', 'F#4'], ['B2', 'F#3', 'A3', 'D4'], ['G2', 'D3', 'B3', 'F#4'], ['A2', 'E3', 'A3', 'C#4']]
      .forEach((notas, i) => colchon(p, { notas, t: i * 16, d: 16, amp: 0.06, ataque: 6, caida: 7 }));
    for (let t = 3; t < 58; t += 4.5 + p.azar() * 4) {
      celesta(p, { nota: ['A5', 'D6', 'E6', 'F#6', 'A6'][Math.floor(p.azar() * 5)], t, amp: 0.03, pan: 0.2 + p.azar() * 0.6 });
    }
    return mezclar(p, { mojado: 0.5 });
  },

};

const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PIEZAS);
for (const nombre of pedidas) {
  if (!PIEZAS[nombre]) throw new Error('Pieza desconocida: ' + nombre);
  const inicio = Date.now();
  const { salida, rmsDb, picoDb } = PIEZAS[nombre]();
  const wav = path.join(os.tmpdir(), `fenix-${nombre}-${process.pid}.wav`);
  guardarWav(wav, salida);
  if (process.env.GUARDAR_WAV) fs.copyFileSync(wav, path.join(process.env.GUARDAR_WAV, nombre + '.wav'));
  fs.mkdirSync(path.join(RAIZ, 'musica'), { recursive: true });
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '128000', wav, path.join(RAIZ, 'musica', nombre + '.m4a')]);
  fs.unlinkSync(wav);
  console.log(`${nombre}: ${(salida[0].length / SR).toFixed(0)} s, RMS ${rmsDb.toFixed(1)} dBFS, pico ${picoDb.toFixed(1)} dBFS, ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
}
