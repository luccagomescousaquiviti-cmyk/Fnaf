// Texturas PBR geradas por código (cor, relevo e rugosidade): nada é baixado.
import * as THREE from 'three';
let SIZE = 512;
export const setTextureSize = n => { SIZE = n; };
function noise(x, y, p, seed) {
  const h = (i, j) => { const n = Math.sin(((i % p + p) % p) * 127.1 + ((j % p + p) % p) * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
const fbm = (x, y, seed, base = 6) => noise(x * base, y * base, base, seed) * .5 + noise(x * base * 3, y * base * 3, base * 3, seed + 1) * .3 + noise(x * base * 11, y * base * 11, base * 11, seed + 2) * .2;
function canvasTex(data, n, srgb, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  c.getContext('2d').putImageData(new ImageData(data, n, n), 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
// fn(u,v,n) devolve [r,g,b,altura,rugosidade]
function pbr(fn, { repeat = 1, bump = 2, metalness = 0, seed = 1, extra = {}, size = SIZE } = {}) {
  const n = size, col = new Uint8ClampedArray(n * n * 4), rou = new Uint8ClampedArray(n * n * 4), nor = new Uint8ClampedArray(n * n * 4), H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, [r, g, b, h, ro] = fn(x / n, y / n, fbm(x / n, y / n, seed));
    col.set([r, g, b, 255], k * 4); rou.set([ro * 255, ro * 255, ro * 255, 255], k * 4); H[k] = h;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, dx = (H[y * n + (x + 1) % n] - H[y * n + (x - 1 + n) % n]) * bump, dy = (H[((y + 1) % n) * n + x] - H[((y - 1 + n) % n) * n + x]) * bump, l = Math.hypot(dx, dy, 1);
    nor.set([(-dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], k * 4);
  }
  return new THREE.MeshStandardMaterial({ map: canvasTex(col, n, true, repeat), normalMap: canvasTex(nor, n, false, repeat),
    roughnessMap: canvasTex(rou, n, false, repeat), roughness: 1, metalness, ...extra });
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export function tiles(a, b, count, rough, seed) {
  return pbr((u, v, n) => { const i = Math.floor(u * count), j = Math.floor(v * count), fu = u * count - i, fv = v * count - j;
    const g = fu < .03 || fv < .03, c = g ? [42, 38, 34] : shade((i + j) % 2 ? a : b, .72 + n * .5);
    return [...c, g ? 0 : 1 + n * .25, g ? .95 : rough + (n - .5) * .5]; }, { seed });
}
export function wall(top, bottom, seed) {
  return pbr((u, v, n) => { const low = v > .64, trim = Math.abs(v - .64) < .018;
    const stain = Math.max(0, noise(u * 5, v * 3, 5, seed + 9) - .55) * 1.1;
    let c = trim ? [120, 90, 56] : low ? shade(bottom, (u * 10 % 1 < .06 ? .55 : .9) + n * .2) : shade(top, .8 + n * .38);
    c = shade(c, 1 - stain - (v > .93 ? .3 : 0));
    return [...c, trim ? 2 : low ? (u * 10 % 1 < .06 ? 0 : 1) : n * .6, low ? .55 + stain : .88]; }, { seed });
}
export function wood(base, seed) {
  return pbr((u, v, n) => { const g = noise(u * 3, v * 40, 40, seed) * .35 + Math.sin((v * 22 + n * 4) * 6.28) * .06;
    return [...shade(base, .68 + g + n * .25), g, .45 + n * .3]; }, { seed, size: 256 });
}
export function metal(base, rough, seed, m = .85) {
  return pbr((u, v, n) => { const rust = Math.max(0, noise(u * 7, v * 7, 7, seed + 3) - .58) * 2.4, sc = noise(u * 90, v * 4, 90, seed) > .82 ? .25 : 0;
    const c = shade(base, .75 + n * .4 + sc);
    return [c[0] + rust * 70, c[1] + rust * 18, c[2] - rust * 30, n * .5 - rust * .4, Math.min(1, rough + rust * .5 + n * .2)]; }, { seed, metalness: m, size: 256, bump: 1.5 });
}
export function fur(base, seed) {   // pelúcia gasta com costuras e manchas
  return pbr((u, v, n) => { const f = noise(u * 130, v * 130, 130, seed), d = Math.max(0, noise(u * 6, v * 6, 6, seed + 5) - .55) * 1.2;
    const seam = Math.abs(u - .5) < .006 || Math.abs(v - .28) < .006, st = seam && (v * 60 % 1 < .5);
    const c = shade(base, (.7 + f * .45 + n * .2) * (1 - d) * (seam ? .5 : 1));
    return [...c, f * 1.3 + (st ? 1 : 0), .92]; }, { seed, size: 256, bump: 1.8 });
}
export function sign(lines, { w = 512, h = 256, bg = '#2a0f0f', fg = '#f3d58a', art } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
  if (art) art(g, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = `bold ${i ? h / 9 : h / 5}px Georgia`; g.fillText(t, w / 2, h * (art ? .72 : .38) + i * h / 5.5, w - 50); });
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .25})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
