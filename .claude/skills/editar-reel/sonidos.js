// Efectos de sonido hechos por código: sin derechos de terceros. Cada uno devuelve muestras a 48 kHz.
const SONIDOS = { no: 'Sin sonido', aire: 'Aire (pasa algo rápido)', lapiz: 'Lápiz dibujando', golpe: 'Golpe grave', pop: 'Pop', clic: 'Clic', brillo: 'Campanita' };
const SONIDO_DE = { gigante: 'aire', editorial: 'aire', tarjetas: 'aire', tiza: 'lapiz', paso: 'pop', cierre: 'brillo' };
function sonido(n) {
  const R = 48000, T = { aire: 0.55, lapiz: 1.35, golpe: 0.5, pop: 0.12, clic: 0.04, brillo: 1.4 }[n]; if (!T) return new Float32Array(0);
  const x = new Float32Array(Math.round(T * R)); let s = 7; const ruido = () => ((s = s * 16807 % 2147483647) / 1073741823.5) - 1, W = 2 * Math.PI;
  let lo = 0, ba = 0, f = 0; const banda = (v, hz, q) => { const g = 2 * Math.sin(Math.PI * hz / R); lo += g * ba; const hi = v - lo - q * ba; ba += g * hi; return ba; };
  for (let i = 0; i < x.length; i++) {
    const t = i / R, p = t / T;
    if (n === 'aire') x[i] = banda(ruido(), 500 + 3200 * Math.sin(Math.PI * p) ** 2, 0.5) * Math.sin(Math.PI * p) ** 2;
    if (n === 'lapiz') { const g = Math.abs(Math.sin(W * (3.1 * t + 0.35 * Math.sin(W * 1.3 * t)))) ** 1.5; x[i] = banda(ruido(), 2600 + 1500 * g, 0.7) * g * Math.min(1, t / 0.03, (T - t) / 0.12); }
    if (n === 'golpe') { f += W * (46 + 95 * Math.exp(-t * 22)) / R; x[i] = Math.sin(f) * Math.exp(-t * 9) + ruido() * 0.25 * Math.exp(-t * 190); }
    if (n === 'pop') { f += W * (380 + 700 * p) / R; x[i] = Math.sin(f) * Math.sin(Math.PI * Math.min(1, p * 1.0)) ** 0.6 * Math.exp(-p * 2.5); }
    if (n === 'clic') x[i] = (ruido() * 0.5 + Math.sin(W * 2100 * t)) * Math.exp(-t * 170);
    if (n === 'brillo') x[i] = [[1046.5, 1], [1568, 0.6], [2093, 0.45], [3136, 0.2]].reduce((a, [h, v], k) => a + Math.sin(W * h * t) * v * Math.exp(-t * (3.2 + k)), 0) * Math.min(1, t / 0.004);
  }
  const fin = Math.round(0.004 * R); for (let i = 0; i < fin; i++) x[x.length - 1 - i] *= i / fin;
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return x.map(v => v / m * 0.8);
}
if (typeof module !== 'undefined') module.exports = { SONIDOS, SONIDO_DE, sonido };
