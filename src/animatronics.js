// Quatro animatrônicos originais: endoesqueleto articulado + carcaças de pelúcia.
import * as THREE from 'three';
import { fur, metal } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let DETAIL = 1;
export const setDetail = d => { DETAIL = d; };
const seg = n => Math.max(8, Math.round(n * DETAIL));
function mesh(geo, mat, parent, pos, scale, rot) {
  const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (scale) m.scale.set(...scale); if (rot) m.rotation.set(...rot);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
const ball = (r, mat, p, pos, scale, rot) => mesh(new THREE.SphereGeometry(r, seg(32), seg(22)), mat, p, pos, scale, rot);
const caps = (r, l, mat, p, pos, scale, rot) => mesh(new THREE.CapsuleGeometry(r, l, seg(8), seg(20)), mat, p, pos, scale, rot);
const cyl = (a, b, h, mat, p, pos, scale, rot) => mesh(new THREE.CylinderGeometry(a, b, h, seg(18)), mat, p, pos, scale, rot);
const cone = (r, h, mat, p, pos, scale, rot) => mesh(new THREE.ConeGeometry(r, h, seg(10)), mat, p, pos, scale, rot);
const group = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

const SPEC = {
  bento:  { fur: [62, 98, 92],   belly: [176, 160, 120], iris: 0xffb020, h: 1.08 },
  lila:   { fur: [186, 172, 182],belly: [222, 214, 214], iris: 0xff3b6b, h: 1.02 },
  tico:   { fur: [34, 32, 40],   belly: [232, 218, 176], iris: 0x44e0ff, h: .98 },
  faisca: { fur: [176, 84, 40],  belly: [214, 196, 168], iris: 0xaaff44, h: 1.0 },
};

export function buildAnimatronic(id) {
  const spec = SPEC[id], seed = { bento: 11, lila: 23, tico: 37, faisca: 51 }[id];
  const skin = fur(spec.fur, seed), belly = fur(spec.belly, seed + 1), steel = metal([120, 118, 112], .4, seed + 2),
    dark = metal([40, 38, 38], .55, seed + 3, .6), black = new THREE.MeshStandardMaterial({ color: 0x07060a, roughness: .35 }),
    tooth = new THREE.MeshStandardMaterial({ color: 0xd9cfa8, roughness: .3 }),
    sclera = new THREE.MeshPhysicalMaterial({ color: 0xd8d3c4, roughness: .08, clearcoat: 1 }),
    iris = new THREE.MeshStandardMaterial({ color: spec.iris, emissive: spec.iris, emissiveIntensity: 1.4, roughness: .15 }),
    accent = new THREE.MeshPhysicalMaterial({ color: { bento: 0x8a1420, lila: 0x35246a, tico: 0xd66a10, faisca: 0x1d5c8c }[id], roughness: .35, clearcoat: .6 });
  const root = new THREE.Group(), body = group(root, 0, 0, 0); body.scale.setScalar(spec.h);

  const joint = (p, r) => { ball(r, dark, p); cyl(r * .45, r * .45, r * 2.5, steel, p, [0, 0, 0], null, [0, 0, Math.PI / 2]); };
  const limb = (p, len, r, shell) => {
    cyl(.028, .028, len, steel, p, [0, -len / 2, 0]);
    cyl(.012, .012, len * .8, dark, p, [.04, -len / 2, -.03], null, [0, 0, .06]);   // pistão
    caps(r, len * .42, shell, p, [0, -len * .5, 0], [1, 1, .95]);
  };
  // pernas
  const legs = [-1, 1].map(s => {
    const hip = group(body, .16 * s, .86, 0); joint(hip, .07); limb(hip, .4, .11, skin);
    const knee = group(hip, 0, -.42, 0); joint(knee, .055); limb(knee, .38, .095, skin);
    const foot = group(knee, 0, -.4, 0);
    if (id === 'tico') { [-.45, 0, .45].forEach(a => caps(.028, .16, accent, foot, [Math.sin(a) * .11, 0, .09], null, [Math.PI / 2, 0, -a])); }
    else { caps(.085, .12, skin, foot, [0, 0, .06], [1.15, 1, .75], [Math.PI / 2, 0, 0]); [-1, 0, 1].forEach(i => ball(.036, belly, foot, [i * .055, -.01, .19])); }
    return { hip, knee, foot };
  });
  // tronco em malha de revolução
  const hips = group(body, 0, .9, 0);
  caps(.12, .14, dark, hips, [0, 0, 0], null, [0, 0, Math.PI / 2]);
  const prof = [[.11, 0], [.24, .07], [.29, .2], [.27, .34], [.29, .46], [.24, .57], [.11, .64]].map(p => new THREE.Vector2(p[0] * (id === 'bento' ? 1.12 : id === 'faisca' ? .9 : 1), p[1]));
  const torso = group(hips, 0, .08, 0);
  mesh(new THREE.LatheGeometry(prof, seg(36)), skin, torso, null, [1, 1, .82]);
  ball(.2, belly, torso, [0, .24, .1], [.95, 1.15, .72]);
  for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(.06, .008, 6, seg(20)), steel, torso, [0, -.06 + i * .022, 0], null, [Math.PI / 2, 0, 0]);
  if (id === 'bento') { [-1, 1].forEach(s => cone(.06, .13, accent, torso, [.065 * s, .57, .22], [1, 1, .5], [0, 0, s * Math.PI / 2])); ball(.03, accent, torso, [0, .57, .23]);
    [.4, .3, .2].forEach(y => ball(.022, black, torso, [0, y, .25])); }
  if (id === 'lila') { mesh(new THREE.TorusGeometry(.17, .03, 8, seg(30)), accent, torso, [0, .58, 0], null, [Math.PI / 2, 0, 0]); ball(.045, new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 1, roughness: .25 }), torso, [0, .53, .2]); }
  if (id === 'faisca') { cone(.15, .26, accent, torso, [0, .47, .19], [1, 1, .25], [Math.PI, 0, 0]); mesh(new THREE.TorusGeometry(.14, .04, 8, seg(30)), accent, torso, [0, .59, 0], null, [Math.PI / 2, 0, 0]); }
  if (id !== 'bento') {
    const tail = group(hips, 0, .06, -.24);
    if (id === 'lila') ball(.11, belly, tail);
    if (id === 'faisca') { caps(.09, .4, skin, tail, [0, .02, -.2], null, [-1.25, 0, 0]); ball(.1, belly, tail, [0, .1, -.45], [1, 1, 1.4]); }
    if (id === 'tico') [-.3, 0, .3].forEach(a => caps(.035, .28, skin, tail, [a * .25, -.03, -.14], [1.3, 1, .4], [-1.9, 0, a]));
  }
  // braços e mãos com três falanges
  const arms = [-1, 1].map(s => {
    const sh = group(torso, .33 * s, .5, 0); sh.rotation.z = .14 * s; joint(sh, .072); limb(sh, .34, .082, skin);
    const el = group(sh, 0, -.36, 0); joint(el, .048); limb(el, .3, .078, skin);
    const hand = group(el, 0, -.33, 0); caps(.06, .04, skin, hand, [0, -.02, 0], [1, 1, .65]);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const thumb = i === 3; let p = group(hand, thumb ? -.065 * s : (i - 1) * .04, thumb ? 0 : -.08, thumb ? .02 : 0);
      if (thumb) p.rotation.z = -.8 * s;
      const chain = [];
      for (let j = 0; j < 3; j++) { ball(.018, dark, p); caps(.017, .032, j === 2 && id === 'faisca' ? steel : skin, p, [0, -.028, 0]);
        if (j === 2) cone(.012, .045, dark, p, [0, -.07, .006], null, [Math.PI, 0, 0]);
        chain.push(p); p = group(p, 0, -.056, 0); }
      fingers.push(chain);
    }
    return { sh, el, hand, fingers, s };
  });
  // cabeça
  for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(.055, .014, 8, seg(18)), dark, torso, [0, .65 + i * .028, 0], null, [Math.PI / 2, 0, 0]);
  const head = group(torso, 0, .9, 0);
  const snoutZ = { bento: .2, lila: .18, tico: .16, faisca: .22 }[id];
  ball(.24, skin, head, [0, .02, -.01], id === 'faisca' ? [1.08, .92, .95] : id === 'lila' ? [.95, 1.04, .95] : [1.12, .98, .98]);
  [-1, 1].forEach(s => ball(.11, skin, head, [.13 * s, -.05, .08]));                    // bochechas
  const jaw = group(head, 0, -.085, .06);
  const teeth = (p, y, z, rx, dir, sharp) => { for (let i = -4; i <= 4; i++) { const a = i / 4.6;
    cone(sharp ? .013 : .017, sharp ? .055 : .036, tooth, p, [Math.sin(a) * rx, y, z + (Math.cos(a) - 1) * .09], [1, 1, .7], [dir < 0 ? Math.PI : 0, 0, 0]); } };
  if (id === 'tico') {   // bico de tucano
    const beak = new THREE.MeshPhysicalMaterial({ color: 0xf0a018, roughness: .3, clearcoat: .8 });
    const up = mesh(new THREE.CylinderGeometry(.02, .11, .42, seg(24)), beak, head, [0, -.02, .38], [1, 1, .72], [Math.PI / 2 + .12, 0, 0]);
    ball(.022, black, up, [0, .21, 0]); mesh(new THREE.TorusGeometry(.095, .016, 8, seg(24)), accent, head, [0, 0, .2], [1, .75, 1]);
    cyl(.02, .085, .34, beak, jaw, [0, -.035, .27], [1, 1, .45], [Math.PI / 2, 0, 0]);
    teeth(head, -.085, .36, .06, -1, true); teeth(jaw, -.012, .32, .055, 1, true);
    [-1, 0, 1].forEach(i => cone(.03, .15, skin, head, [i * .06, .27, -.02], null, [-.3, 0, -i * .35]));
  } else {
    ball(.115, belly, head, [0, -.035, snoutZ], id === 'faisca' ? [.9, .62, 1.45] : [1.18, .72, .95]);
    ball(.035, black, head, [0, .01, snoutZ + (id === 'faisca' ? .165 : .105)], [1.3, .9, 1]);
    ball(.095, belly, jaw, [0, -.055, snoutZ - .07], id === 'faisca' ? [.85, .4, 1.5] : [1.1, .45, 1.05]);
    ball(.07, black, jaw, [0, -.025, snoutZ - .08], [1, .25, 1.2]);
    teeth(head, -.098, snoutZ + .085, .085, -1, id === 'faisca'); teeth(jaw, -.022, snoutZ + .02, .075, 1, id === 'faisca');
    [-1, 1].forEach(s => { for (let i = 0; i < 3; i++) ball(.007, black, head, [s * (.05 + i * .022), -.035 - (i % 2) * .02, snoutZ + .105 - i * .012]); });
  }
  // orelhas
  const ears = [-1, 1].map(s => {
    const e = group(head, .16 * s, .19, -.02);
    if (id === 'bento') { ball(.095, skin, e, [.03 * s, .05, 0], [1, 1, .5]); ball(.058, belly, e, [.03 * s, .05, .035], [1, 1, .3]); }
    if (id === 'lila') { e.position.x = .09 * s; caps(.06, .3, skin, e, [0, .2, 0], [1, 1, .5]); caps(.032, .25, accent, e, [0, .2, .026], [1, 1, .25]);
      e.rotation.z = -.14 * s; if (s > 0) { e.rotation.z = -.9; e.rotation.x = .2; } }
    if (id === 'faisca') { cone(.085, .24, skin, e, [.02 * s, .09, 0], [1, 1, .5], [0, 0, -.25 * s]); cone(.048, .16, black, e, [.02 * s, .075, .034], [1, 1, .25], [0, 0, -.25 * s]); }
    return e;
  });
  // olhos com pálpebra
  const eyes = [-1, 1].map(s => {
    const socket = group(head, .095 * s, .065, .185);
    ball(.07, black, socket, [0, 0, -.025], [1, 1, .6]);
    const eye = group(socket, 0, 0, .002); ball(.052, sclera, eye); ball(.027, iris, eye, [0, 0, .042], [1, 1, .45]); ball(.012, black, eye, [0, 0, .056], [1, 1, .35]);
    ball(.005, new THREE.MeshBasicMaterial({ color: 0xffffff }), eye, [.012, .012, .058]);
    const lid = mesh(new THREE.SphereGeometry(.06, seg(24), seg(10), 0, Math.PI * 2, 0, Math.PI * .42), skin, socket, [0, 0, .002], null, [.25, 0, 0]);
    caps(.018, .1, skin, socket, [0, .075, .02], null, [0, 0, Math.PI / 2 + s * (id === 'bento' ? .05 : .22)]);
    return { eye, lid };
  });
  if (id === 'bento') { cyl(.085, .1, .035, black, head, [.07, .26, -.03], null, [0, 0, -.18]); cyl(.065, .065, .12, black, head, [.085, .33, -.03], null, [0, 0, -.18]); cyl(.067, .067, .025, accent, head, [.078, .29, -.03], null, [0, 0, -.18]); }
  // rachaduras que mostram o metal
  if (id === 'faisca' || id === 'lila') [[.2, .12, .09], [-.18, .3, .12]].forEach(p => { ball(.05, dark, torso, p, [1, 1.3, .6]); cyl(.008, .008, .12, steel, torso, [p[0] * 1.1, p[1], p[2] * 1.1], null, [.4, 0, .7]); });

  root.userData = { id, body, hips, torso, head, jaw, arms, legs, ears, eyes, iris, phase: seed, walk: 0, scare: 0, lookAt: null, glitch: 0 };
  return root;
}

export function animate(a, t, dt) {
  const u = a.userData, p = t + u.phase, w = u.walk, s = u.scare;
  const swing = Math.sin(p * 6) * w;
  u.legs.forEach((l, i) => { const k = i ? -1 : 1; l.hip.rotation.x = swing * .5 * k; l.knee.rotation.x = Math.max(0, -Math.cos(p * 6) * k) * .8 * w; });
  u.body.position.y = Math.abs(Math.cos(p * 6)) * .03 * w;
  u.torso.rotation.set(Math.sin(p * 1.3) * .015 + s * .28, Math.sin(p * .4) * .05, Math.sin(p * .9) * .012 + swing * .04);
  u.arms.forEach((m, i) => { const k = i ? 1 : -1;
    m.sh.rotation.x = swing * .45 * k + Math.sin(p * 1.1 + i) * .04 - s * 1.55;
    m.sh.rotation.z = .14 * m.s + s * .3 * m.s; m.el.rotation.x = -.18 - w * .25 - s * .45;
    m.fingers.forEach((c, f) => c.forEach((j, n) => { j.rotation.x = -(n ? .22 : .08) - Math.sin(p * 1.7 + f) * .1 + s * (n ? -.25 : .35); })); });
  // movimentos mecânicos com falhas
  if (Math.random() < dt * .35) u.glitch = .18 + Math.random() * .2;
  u.glitch = Math.max(0, u.glitch - dt);
  const g = u.glitch > 0 ? (Math.random() - .5) * .3 : 0;
  u.head.rotation.set(Math.sin(p * .7) * .07 + g * .5 - s * .2, Math.sin(p * .33) * .35 * (1 - s) + g, Math.sin(p * .21) * .12 + g * .6 + s * Math.sin(t * 38) * .18);
  u.jaw.rotation.x = s ? .35 + Math.abs(Math.sin(t * 24)) * .35 : Math.max(0, Math.sin(p * .8) - .75) * .9 + Math.abs(g);
  u.ears.forEach((e, i) => { e.rotation.x = (u.id === 'lila' && i ? .2 : 0) + Math.sin(p * 2 + i * 2) * .03 + g * .7; });
  const blink = Math.sin(p * .9) > .985 ? 1 : 0;
  u.eyes.forEach(e => { e.eye.rotation.set(Math.sin(p * 1.9) * .12 * (1 - s), Math.sin(p * .8) * Math.sin(p * 2.3) * .45 * (1 - s), 0); e.lid.rotation.x = blink ? 1.45 : s ? -.5 : .25; });
  u.iris.emissiveIntensity = s ? 3.5 : 1.2 + Math.sin(p * 9) * .1;
}
